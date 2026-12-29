import crypto from 'node:crypto';
import mongoose from 'mongoose';
import HeatmapOrderSnapshot from '../models/HeatmapOrderSnapshot.js';
import Order from '../models/Order.js';
import Product, { isPlanetSodaCategory } from '../models/Product.js';
import Transaction from '../models/Transaction.js';
import { ApiError } from '../utils/ApiError.js';
import {
  deductWholeStockForPosSale,
  fulfillReservedStockForItems,
  releaseReservedStockForItems,
  reserveStockForItems,
} from './inventory.service.js';
import { evaluateAndAdjustPrice } from './pricing.service.js';
import {
  deductLocalIngredientsForOrder,
  restoreLocalIngredientsForOrder,
  validateLocalIngredientsForOrder,
} from './localInventory.service.js';
import { emitNewOrder, emitOrderStatusUpdated } from '../sockets/socket.js';

const ensureValidObjectId = (id, label = 'Order ID') => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(400, `Invalid ${label} format.`);
  }
};

const roundCurrency = (value) => Math.round(value * 100) / 100;

const generateBillNumber = () => {
  const now = new Date();
  const datePart = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(
    now.getDate()
  ).padStart(2, '0')}`;
  const randomPart = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `SX-${datePart}-${randomPart}`;
};

const generateCollectionCode = () => {
  return crypto.randomBytes(3).toString('hex').toUpperCase();
};

const triggerOrderDemandEvaluation = async (items, userId) => {
  await Promise.all(
    items.map(async (item) => {
      try {
        await evaluateAndAdjustPrice(item.productId, {
          evaluatedBy: 'ORDER_EVENT',
          userId,
        });
      } catch (err) {
        console.warn(`[ORDER PRICING SYNC] Failed for ${item.productId}:`, err.message);
      }
    })
  );
};

/**
 * Place a customer order at live confirmed market prices and reserve stock atomically.
 * Generates a bill/receipt record for physical shop collection.
 */
export const createCustomerOrder = async (
  customerId,
  {
    items,
    notes = '',
    paymentMethod = 'counter_cash',
    fulfillmentMode = 'walk_in',
    customerName = '',
    customerPhone = '',
    discountAmount = 0,
  }
) => {
  // Merge duplicate product lines (preserving sodaVariant: regular | add_on | reorder)
  const mergedMap = new Map();
  for (const item of items) {
    ensureValidObjectId(item.productId, 'Product ID');
    const variant = ['regular', 'add_on', 'reorder'].includes(item.sodaVariant)
      ? item.sodaVariant
      : 'regular';
    const mergeKey = `${item.productId}::${variant}`;
    const existing = mergedMap.get(mergeKey);
    if (existing) {
      existing.quantity += item.quantity;
      if (item.expectedUnitPrice !== undefined) {
        existing.expectedUnitPrice = item.expectedUnitPrice;
      }
    } else {
      mergedMap.set(mergeKey, {
        productId: item.productId,
        quantity: item.quantity,
        expectedUnitPrice: item.expectedUnitPrice,
        sodaVariant: variant,
      });
    }
  }

  const normalizedInputs = Array.from(mergedMap.values());
  const productIds = normalizedInputs.map((i) => i.productId);
  const products = await Product.find({ _id: { $in: productIds } });
  const productMap = new Map(products.map((p) => [p._id.toString(), p]));

  const priceChanges = [];
  const snapshotItems = [];
  const stockSaleItems = [];

  for (const input of normalizedInputs) {
    const product = productMap.get(input.productId);
    if (!product || product.status !== 'active') {
      throw new ApiError(404, 'One or more selected beverages are unavailable.');
    }

    const isSodaTank =
      product.inventoryMode === 'soda_tank' || isPlanetSodaCategory(product.category);
    const variant = isSodaTank ? input.sodaVariant || 'regular' : 'regular';
    const baseName = String(product.name || '')
      .replace(/\s*[-\u2013\u2014]?\s*regular\s*$/i, '')
      .trim();
    const displayName =
      variant === 'add_on'
        ? `${baseName} - Add-on`
        : variant === 'reorder'
          ? `${baseName} - Re-order`
          : product.name;
    const effectiveUnitPrice =
      variant === 'add_on'
        ? 20
        : variant === 'reorder'
          ? 10
          : product.currentPrice;

    if (
      input.expectedUnitPrice !== undefined &&
      Math.abs(effectiveUnitPrice - input.expectedUnitPrice) > 0.01
    ) {
      priceChanges.push({
        productId: product._id,
        name: displayName,
        expectedUnitPrice: input.expectedUnitPrice,
        currentPrice: effectiveUnitPrice,
      });
    }

    const lineTotal = roundCurrency(effectiveUnitPrice * input.quantity);
    snapshotItems.push({
      productId: product._id,
      productName: displayName,
      category: product.category,
      quantity: input.quantity,
      unitPrice: effectiveUnitPrice,
      lineTotal,
    });
    stockSaleItems.push({
      productId: product._id,
      productName: displayName,
      quantity: input.quantity,
      isSodaTank,
    });
  }

  if (priceChanges.length > 0) {
    const summary = priceChanges
      .map((c) => `${c.name}: ₹${c.expectedUnitPrice} → ₹${c.currentPrice}`)
      .join(', ');
    throw new ApiError(
      409,
      `Market price updated (${summary}). Please review the updated bill before confirming.`,
      { priceChanges }
    );
  }

  await validateLocalIngredientsForOrder(stockSaleItems);

  const orderId = new mongoose.Types.ObjectId();
  const billNumber = generateBillNumber();
  const collectionCode = generateCollectionCode();

  await deductWholeStockForPosSale(stockSaleItems, {
    userId: customerId,
    orderId: orderId.toString(),
    billNumber,
  });

  try {
    const now = new Date();
    const totalQuantity = snapshotItems.reduce((sum, item) => sum + item.quantity, 0);
    const subtotal = roundCurrency(
      snapshotItems.reduce((sum, item) => sum + item.lineTotal, 0)
    );
    const cleanDiscount = roundCurrency(
      Math.min(subtotal, Math.max(0, Number(discountAmount || 0)))
    );
    const totalAmount = Math.max(1, roundCurrency(subtotal - cleanDiscount));

    const order = await Order.create({
      _id: orderId,
      billNumber,
      collectionCode,
      customerId,
      customerName: customerName.trim() || 'Walk-in Customer',
      customerPhone: customerPhone.trim(),
      orderSource: 'counter',
      fulfillmentMode,
      paymentMethod,
      discountAmount: cleanDiscount,
      items: snapshotItems,
      totalQuantity,
      totalAmount,
      orderStatus: 'completed',
      paymentStatus: 'paid',
      collectionStatus: 'collected',
      collectedAt: now,
      notes: notes.trim(),
    });

    await Transaction.create({
      orderId: order._id,
      customerId,
      billNumber,
      amount: totalAmount,
      paymentMethod,
      status: 'completed',
      collectedBy: customerId,
    });

    await deductLocalIngredientsForOrder(snapshotItems, {
      orderId: order._id,
      billNumber,
      userId: customerId,
      source: 'snack_exchange_order',
    }).catch((deductErr) => {
      console.warn('[LOCAL INVENTORY DEDUCT]', deductErr.message);
    });

    await triggerOrderDemandEvaluation(snapshotItems, customerId);

    const populatedOrder = await Order.findById(order._id).populate(
      'customerId',
      'name email phone'
    );
    emitNewOrder(populatedOrder);
    return populatedOrder;
  } catch (error) {
    await Order.deleteOne({ _id: orderId }).catch(() => {});
    await Transaction.deleteOne({ orderId }).catch(() => {});
    // Release stock if Order or Transaction creation failed after reservation
    await releaseReservedStockForItems(snapshotItems, {
      userId: customerId,
      orderId: orderId.toString(),
      reason: 'Rollback after order creation failure',
    }).catch((releaseErr) => {
      console.error('[ORDER ROLLBACK] Failed to release reserved stock:', releaseErr.message);
    });
    throw error;
  }
};

/**
 * List purchase history for the authenticated customer.
 */
export const getCustomerOrders = async (customerId) => {
  return Order.find({ customerId })
    .populate('customerId', 'name email phone')
    .sort({ createdAt: -1 });
};

/**
 * Retrieve a single customer order receipt/bill.
 */
export const getCustomerOrderById = async (customerId, orderId) => {
  ensureValidObjectId(orderId);

  const order = await Order.findOne({ _id: orderId, customerId }).populate(
    'customerId',
    'name email phone'
  );
  if (!order) {
    throw new ApiError(404, 'Order bill not found.');
  }

  return order;
};

/**
 * Cancel a customer order and atomically release reserved stock back to available inventory.
 */
export const cancelCustomerOrder = async (customerId, orderId, { reason = '' } = {}) => {
  ensureValidObjectId(orderId);

  const order = await Order.findOne({ _id: orderId, customerId });
  if (!order) {
    throw new ApiError(404, 'Order not found.');
  }

  if (order.orderStatus === 'completed') {
    throw new ApiError(400, 'Collected orders cannot be cancelled.');
  }
  if (order.orderStatus === 'cancelled') {
    throw new ApiError(400, 'This order is already cancelled.');
  }

  const finalReason = reason.trim() || 'Cancelled by customer';

  await releaseReservedStockForItems(order.items, {
    userId: customerId,
    orderId: order._id.toString(),
    reason: finalReason,
  });

  order.orderStatus = 'cancelled';
  order.collectionStatus = 'cancelled';
  order.cancelReason = finalReason;
  order.cancelledAt = new Date();
  await order.save();

  await restoreLocalIngredientsForOrder(order._id, {
    userId: customerId,
    reason: finalReason,
  }).catch((restoreErr) => {
    console.warn('[LOCAL INVENTORY RESTORE]', restoreErr.message);
  });

  await Transaction.findOneAndUpdate(
    { orderId: order._id },
    { $set: { status: 'cancelled' } }
  );

  const updatedOrder = await Order.findById(order._id).populate(
    'customerId',
    'name email phone'
  );
  emitOrderStatusUpdated(updatedOrder);
  return updatedOrder;
};

/**
 * List all orders for Shop Owner / Admin collection management.
 */
export const getOwnerOrders = async ({ status = '' } = {}) => {
  const filter = {};
  if (status && status !== 'all') {
    filter.orderStatus = status;
  }

  return Order.find(filter)
    .populate('customerId', 'name email phone')
    .sort({ createdAt: -1 });
};

/**
 * Update order status & collection workflow (Shop Owner / Admin).
 */
export const updateOwnerOrderStatus = async (
  orderId,
  { orderStatus, paymentMethod = 'counter_cash', reason = '' },
  ownerId
) => {
  ensureValidObjectId(orderId);

  const order = await Order.findById(orderId);
  if (!order) {
    throw new ApiError(404, 'Order not found.');
  }

  if (order.orderStatus === 'completed' || order.orderStatus === 'cancelled') {
    throw new ApiError(400, `Cannot change status of a ${order.orderStatus} order.`);
  }

  if (orderStatus === order.orderStatus) {
    return Order.findById(order._id).populate('customerId', 'name email phone');
  }

  if (orderStatus === 'ready_for_collection') {
    order.orderStatus = 'ready_for_collection';
    order.collectionStatus = 'ready';
    await order.save();
  } else if (orderStatus === 'completed') {
    await fulfillReservedStockForItems(order.items, {
      userId: ownerId,
      orderId: order._id.toString(),
    });

    order.orderStatus = 'completed';
    order.collectionStatus = 'collected';
    order.paymentStatus = 'paid';
    order.collectedAt = new Date();
    await order.save();

    await Transaction.findOneAndUpdate(
      { orderId: order._id },
      {
        $set: {
          status: 'completed',
          paymentMethod,
          collectedBy: ownerId,
        },
      }
    );

    await triggerOrderDemandEvaluation(order.items, ownerId);
  } else if (orderStatus === 'cancelled') {
    const finalReason = reason.trim() || 'Cancelled by shop owner';
    await releaseReservedStockForItems(order.items, {
      userId: ownerId,
      orderId: order._id.toString(),
      reason: finalReason,
    });

    order.orderStatus = 'cancelled';
    order.collectionStatus = 'cancelled';
    order.cancelReason = finalReason;
    order.cancelledAt = new Date();
    await order.save();

    await restoreLocalIngredientsForOrder(order._id, {
      userId: ownerId,
      reason: finalReason,
    }).catch((restoreErr) => {
      console.warn('[LOCAL INVENTORY RESTORE]', restoreErr.message);
    });

    await Transaction.findOneAndUpdate(
      { orderId: order._id },
      { $set: { status: 'cancelled' } }
    );
  } else {
    order.orderStatus = orderStatus;
    await order.save();
  }

  const updatedOrder = await Order.findById(order._id).populate(
    'customerId',
    'name email phone'
  );
  emitOrderStatusUpdated(updatedOrder);
  return updatedOrder;
};

/**
 * Delete a single bill from a customer's billing history.
 */
export const deleteCustomerOrder = async (customerId, orderId) => {
  ensureValidObjectId(orderId);
  const deleted = await Order.findOneAndDelete({ _id: orderId, customerId });
  if (!deleted) {
    throw new ApiError(404, 'Order bill not found.');
  }
  await Transaction.deleteMany({ orderId: deleted._id });
  return deleted;
};

/**
 * Delete all bills from a customer's billing history.
 */
export const deleteAllCustomerOrders = async (customerId) => {
  const orders = await Order.find({ customerId }, { _id: 1 }).lean();
  const ids = orders.map((o) => o._id);
  const result = await Order.deleteMany({ customerId });
  if (ids.length > 0) {
    await Transaction.deleteMany({ orderId: { $in: ids } });
  }
  return { deletedCount: result.deletedCount || 0 };
};

const archiveOrdersForHeatmap = async (orders = []) => {
  const valid = (orders || []).filter((o) => o && o._id && o.orderStatus !== 'cancelled');
  if (valid.length === 0) return;
  const ops = valid.map((o) => ({
    updateOne: {
      filter: { sourceOrderId: String(o._id) },
      update: {
        $setOnInsert: {
          sourceOrderId: String(o._id),
          createdAt: o.createdAt || new Date(),
          totalAmount: Number(o.totalAmount || 0),
          orderStatus: o.orderStatus || 'completed',
        },
      },
      upsert: true,
    },
  }));
  await HeatmapOrderSnapshot.bulkWrite(ops, { ordered: false }).catch(() => {});
};

/**
 * Delete any single bill from shop owner billing history.
 */
export const deleteOwnerOrder = async (orderId) => {
  ensureValidObjectId(orderId);
  const existing = await Order.findById(orderId).lean();
  if (!existing) {
    throw new ApiError(404, 'Order bill not found.');
  }
  await archiveOrdersForHeatmap([existing]);
  const deleted = await Order.findByIdAndDelete(orderId);
  if (!deleted) {
    throw new ApiError(404, 'Order bill not found.');
  }
  await Transaction.deleteMany({ orderId: deleted._id });
  return deleted;
};

/**
 * Delete all bills across the shop from shop owner billing history.
 */
export const deleteAllOwnerOrders = async () => {
  const existingOrders = await Order.find({})
    .select('_id createdAt totalAmount orderStatus')
    .lean();
  await archiveOrdersForHeatmap(existingOrders);
  const result = await Order.deleteMany({});
  await Transaction.deleteMany({});
  return { deletedCount: result.deletedCount || 0 };
};
