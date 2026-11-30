import mongoose from 'mongoose';
import Inventory from '../models/Inventory.js';
import Product from '../models/Product.js';
import { ApiError } from '../utils/ApiError.js';
import { emitInventoryUpdated } from '../sockets/socket.js';

const ensureValidObjectId = (id) => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(400, 'Invalid product ID format.');
  }
};

const syncPriceAfterStockChange = async (productId, userId = null) => {
  try {
    const { evaluateAndAdjustPrice } = await import('./pricing.service.js');
    await evaluateAndAdjustPrice(productId, {
      evaluatedBy: 'INVENTORY_EVENT',
      userId,
    });
  } catch (error) {
    console.warn(`[PRICING SYNC] Skipped price sync for ${productId}:`, error.message);
  }
};

/**
 * Ensure an Inventory document exists for a given product.
 */
export const ensureInventoryForProduct = async (productId, session = null) => {
  const options = {
    upsert: true,
    new: true,
    setDefaultsOnInsert: true,
    ...(session ? { session } : {}),
  };

  return Inventory.findOneAndUpdate(
    { productId },
    {
      $setOnInsert: {
        productId,
        totalStock: 0,
        availableStock: 0,
        reservedStock: 0,
        soldStock: 0,
        damagedStock: 0,
        expiredStock: 0,
        lowStockThreshold: 10,
      },
    },
    options
  );
};

/**
 * Retrieve all inventories with product details, summary KPIs, and low-stock alerts.
 */
export const getOwnerInventorySummary = async () => {
  const products = await Product.find({}).sort({ createdAt: 1 });
  await Promise.all(products.map((product) => ensureInventoryForProduct(product._id)));

  const inventories = await Inventory.find({})
    .populate('productId', 'name category image currentPrice minPrice maxPrice status')
    .sort({ createdAt: 1 });

  const items = inventories.filter((inv) => Boolean(inv.productId));

  const alerts = items
    .filter((inv) => inv.availableStock <= inv.lowStockThreshold)
    .map((inv) => ({
      productId: inv.productId._id,
      productName: inv.productId.name,
      availableStock: inv.availableStock,
      lowStockThreshold: inv.lowStockThreshold,
      severity: inv.availableStock === 0 ? 'OUT_OF_STOCK' : 'LOW_STOCK',
    }));

  const summary = items.reduce(
    (acc, inv) => {
      acc.totalAvailable += inv.availableStock;
      acc.totalReserved += inv.reservedStock;
      acc.totalSold += inv.soldStock;
      acc.totalDamaged += inv.damagedStock;
      acc.totalExpired += inv.expiredStock;
      return acc;
    },
    {
      totalProducts: items.length,
      totalAvailable: 0,
      totalReserved: 0,
      totalSold: 0,
      totalDamaged: 0,
      totalExpired: 0,
      lowStockCount: alerts.length,
    }
  );

  return { summary, alerts, items };
};

/**
 * Retrieve a single product's inventory record with full movement history.
 */
export const getProductInventory = async (productId) => {
  ensureValidObjectId(productId);

  const product = await Product.findById(productId);
  if (!product) {
    throw new ApiError(404, 'Product not found.');
  }

  await ensureInventoryForProduct(productId);
  return Inventory.findOne({ productId }).populate(
    'productId',
    'name category image currentPrice status'
  );
};

/**
 * Add incoming stock atomically for a product.
 */
export const addStock = async ({
  productId,
  quantity,
  type = 'STOCK_IN',
  reason = 'Incoming stock replenishment',
  userId = null,
}) => {
  ensureValidObjectId(productId);

  const product = await Product.findById(productId);
  if (!product) {
    throw new ApiError(404, 'Product not found.');
  }

  const existing = await ensureInventoryForProduct(productId);
  const previousAvailable = existing.availableStock;

  const updated = await Inventory.findOneAndUpdate(
    { productId },
    {
      $inc: {
        totalStock: quantity,
        availableStock: quantity,
      },
      $push: {
        history: {
          $each: [
            {
              type,
              quantityChange: quantity,
              previousAvailable,
              newAvailable: previousAvailable + quantity,
              reason: reason || 'Incoming stock replenishment',
              performedBy: userId,
            },
          ],
          $slice: -100,
        },
      },
    },
    { new: true }
  ).populate('productId', 'name category image currentPrice status');

  await syncPriceAfterStockChange(productId, userId);

  const refreshed = await Inventory.findOne({ productId }).populate(
    'productId',
    'name category image currentPrice status'
  );
  emitInventoryUpdated(refreshed);
  return refreshed;
};

/**
 * Record damaged/expired stock, adjust available stock, or update low-stock threshold.
 */
export const updateInventory = async (productId, payload, userId = null) => {
  ensureValidObjectId(productId);

  const product = await Product.findById(productId);
  if (!product) {
    throw new ApiError(404, 'Product not found.');
  }

  const current = await ensureInventoryForProduct(productId);

  if (payload.action === 'damaged' || payload.action === 'expired') {
    const qty = payload.quantity;
    const isDamaged = payload.action === 'damaged';
    const incFields = isDamaged
      ? { availableStock: -qty, damagedStock: qty }
      : { availableStock: -qty, expiredStock: qty };

    const updated = await Inventory.findOneAndUpdate(
      {
        productId,
        availableStock: { $gte: qty },
      },
      {
        $inc: incFields,
        ...(payload.lowStockThreshold !== undefined
          ? { $set: { lowStockThreshold: payload.lowStockThreshold } }
          : {}),
        $push: {
          history: {
            $each: [
              {
                type: isDamaged ? 'DAMAGED' : 'EXPIRED',
                quantityChange: -qty,
                previousAvailable: current.availableStock,
                newAvailable: current.availableStock - qty,
                reason:
                  payload.reason ||
                  (isDamaged ? 'Recorded damaged stock' : 'Recorded expired stock'),
                performedBy: userId,
              },
            ],
            $slice: -100,
          },
        },
      },
      { new: true }
    ).populate('productId', 'name category image currentPrice status');

    if (!updated) {
      throw new ApiError(
        400,
        `Insufficient available stock (${current.availableStock}) to deduct ${qty} ${payload.action} bottles.`
      );
    }

    await syncPriceAfterStockChange(productId, userId);

    const refreshed = await Inventory.findOne({ productId }).populate(
      'productId',
      'name category image currentPrice status'
    );
    emitInventoryUpdated(refreshed);
    return refreshed;
  }

  const setFields = {};
  const historyEntries = [];

  if (payload.availableStock !== undefined) {
    const newAvailable = payload.availableStock;
    const delta = newAvailable - current.availableStock;
    const recalculatedTotal =
      newAvailable +
      current.reservedStock +
      current.soldStock +
      current.damagedStock +
      current.expiredStock;

    setFields.availableStock = newAvailable;
    setFields.totalStock = recalculatedTotal;

    historyEntries.push({
      type: 'ADJUSTMENT',
      quantityChange: delta,
      previousAvailable: current.availableStock,
      newAvailable,
      reason: payload.reason || 'Manual available stock update by owner',
      performedBy: userId,
    });
  }

  if (payload.lowStockThreshold !== undefined) {
    setFields.lowStockThreshold = payload.lowStockThreshold;
  }

  const updateQuery = {
    $set: setFields,
  };
  if (historyEntries.length > 0) {
    updateQuery.$push = {
      history: {
        $each: historyEntries,
        $slice: -100,
      },
    };
  }

  const saved = await Inventory.findOneAndUpdate({ productId }, updateQuery, { new: true }).populate(
    'productId',
    'name category image currentPrice status'
  );

  await syncPriceAfterStockChange(productId, userId);

  const refreshed = await Inventory.findOne({ productId }).populate(
    'productId',
    'name category image currentPrice status'
  );
  emitInventoryUpdated(refreshed);
  return refreshed;
};

/**
 * Atomically reserve available stock for one or more order items.
 * Prevents overselling even under concurrent requests.
 */
export const reserveStockForItems = async (
  items,
  { userId = null, orderId = '', session = null, skipPriceSync = false } = {}
) => {
  const reservedRecords = [];

  try {
    for (const item of items) {
      const updated = await Inventory.findOneAndUpdate(
        {
          productId: item.productId,
          availableStock: { $gte: item.quantity },
        },
        [
          {
            $set: {
              availableStock: { $subtract: ['$availableStock', item.quantity] },
              reservedStock: { $add: ['$reservedStock', item.quantity] },
              history: {
                $slice: [
                  {
                    $concatArrays: [
                      '$history',
                      [
                        {
                          type: 'RESERVED',
                          quantityChange: -item.quantity,
                          previousAvailable: '$availableStock',
                          newAvailable: { $subtract: ['$availableStock', item.quantity] },
                          reason: 'Stock reserved for pending order',
                          performedBy: userId,
                          referenceId: String(orderId || ''),
                          createdAt: new Date(),
                        },
                      ],
                    ],
                  },
                  -100,
                ],
              },
            },
          },
        ],
        {
          new: true,
          ...(session ? { session } : {}),
        }
      );

      if (!updated) {
        const currentInv = await Inventory.findOne({ productId: item.productId }).populate(
          'productId',
          'name'
        );
        const productName = currentInv?.productId?.name || 'Product';
        const available = currentInv?.availableStock ?? 0;
        throw new ApiError(
          400,
          `Insufficient stock for ${productName}. Requested ${item.quantity}, available ${available}.`
        );
      }

      reservedRecords.push({ productId: item.productId, quantity: item.quantity, updated });
    }

    for (const rec of reservedRecords) {
      emitInventoryUpdated(rec.updated);
    }

    if (!session && !skipPriceSync) {
      await Promise.all(
        reservedRecords.map((rec) => syncPriceAfterStockChange(rec.productId, userId))
      );
    }

    return reservedRecords;
  } catch (error) {
    // Compensate if no external DB transaction session was provided
    if (!session && reservedRecords.length > 0) {
      await releaseReservedStockForItems(reservedRecords, {
        userId,
        orderId,
        reason: 'Rollback after failed multi-item reservation',
      });
    }
    throw error;
  }
};

/**
 * Atomically release reserved stock back to available stock (e.g. cancelled order).
 */
export const releaseReservedStockForItems = async (
  items,
  { userId = null, orderId = '', reason = 'Reserved stock released on cancellation', session = null } = {}
) => {
  const released = [];

  for (const item of items) {
    const updated = await Inventory.findOneAndUpdate(
      {
        productId: item.productId,
        reservedStock: { $gte: item.quantity },
      },
      [
        {
          $set: {
            reservedStock: { $subtract: ['$reservedStock', item.quantity] },
            availableStock: { $add: ['$availableStock', item.quantity] },
            history: {
              $slice: [
                {
                  $concatArrays: [
                    '$history',
                    [
                      {
                        type: 'RELEASED',
                        quantityChange: item.quantity,
                        previousAvailable: '$availableStock',
                        newAvailable: { $add: ['$availableStock', item.quantity] },
                        reason,
                        performedBy: userId,
                        referenceId: String(orderId || ''),
                        createdAt: new Date(),
                      },
                    ],
                  ],
                },
                -100,
              ],
            },
          },
        },
      ],
      {
        new: true,
        ...(session ? { session } : {}),
      }
    );

    if (!updated) {
      throw new ApiError(400, 'Unable to release reserved stock: insufficient reserved quantity.');
    }

    released.push(updated);
    emitInventoryUpdated(updated);
  }

  if (!session) {
    await Promise.all(
      items.map((item) => syncPriceAfterStockChange(item.productId, userId))
    );
  }

  return released;
};

/**
 * Convert reserved stock into sold stock when an order is fulfilled/collected.
 */
export const fulfillReservedStockForItems = async (
  items,
  { userId = null, orderId = '', session = null } = {}
) => {
  const fulfilled = [];

  for (const item of items) {
    const updated = await Inventory.findOneAndUpdate(
      {
        productId: item.productId,
        reservedStock: { $gte: item.quantity },
      },
      [
        {
          $set: {
            reservedStock: { $subtract: ['$reservedStock', item.quantity] },
            soldStock: { $add: ['$soldStock', item.quantity] },
            history: {
              $slice: [
                {
                  $concatArrays: [
                    '$history',
                    [
                      {
                        type: 'FULFILLED',
                        quantityChange: 0,
                        previousAvailable: '$availableStock',
                        newAvailable: '$availableStock',
                        reason: 'Order fulfilled and collected by customer',
                        performedBy: userId,
                        referenceId: String(orderId || ''),
                        createdAt: new Date(),
                      },
                    ],
                  ],
                },
                -100,
              ],
            },
          },
        },
      ],
      {
        new: true,
        ...(session ? { session } : {}),
      }
    );

    if (!updated) {
      throw new ApiError(400, 'Unable to fulfill stock: insufficient reserved quantity.');
    }

    fulfilled.push(updated);
    emitInventoryUpdated(updated);
  }

  return fulfilled;
};
