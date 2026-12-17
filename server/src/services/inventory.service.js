import mongoose from 'mongoose';
import Inventory from '../models/Inventory.js';
import Product, { isPlanetSodaCategory } from '../models/Product.js';
import PurchaseEntry from '../models/PurchaseEntry.js';
import { ApiError } from '../utils/ApiError.js';
import { emitInventoryUpdated } from '../sockets/socket.js';

const DEFAULT_SERVING_ML = 250;
const DEFAULT_TANK_LITRES = 16;

const getServingMl = (doc) =>
  Math.max(50, Math.round(Number(doc?.servingSizeMl || DEFAULT_SERVING_ML)));

const getTankLitres = (doc) => {
  const n = Number(doc?.tankCapacityLitres);
  return Number.isFinite(n) && n >= 0.25 ? n : DEFAULT_TANK_LITRES;
};

const getTankCapacityServings = (tankLitres, servingMl) =>
  Math.max(1, Math.round((Number(tankLitres) * 1000) / Number(servingMl)));

const isEvenServingVolume = (litres, servingMl) => {
  const totalMl = Number(litres) * 1000;
  const servings = Math.round(totalMl / servingMl);
  return Number.isFinite(litres) && servings >= 1 && Math.abs(servings * servingMl - totalMl) < 0.01;
};

const formatLitresLabel = (servings, servingMl = DEFAULT_SERVING_ML) => {
  const ml = Math.max(0, Number(servings || 0)) * servingMl;
  if (ml === 0) return '0 L';
  if (ml < 1000) return `${ml} ml`;
  return `${Number((ml / 1000).toFixed(3))} L`;
};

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
        servingSizeMl: DEFAULT_SERVING_ML,
        tankCapacityLitres: DEFAULT_TANK_LITRES,
      },
    },
    options
  );
};

/**
 * Bulk-create default Inventory documents for any products that don't have one yet.
 */
export const ensureMissingInventoriesForProducts = async (productIds = []) => {
  if (!Array.isArray(productIds) || productIds.length === 0) return;

  const existingInventories = await Inventory.find({}).select('productId').lean();
  const existingIds = new Set(existingInventories.map((inv) => String(inv.productId)));
  const missingDocs = productIds
    .filter((id) => !existingIds.has(String(id)))
    .map((id) => ({
      productId: id,
      totalStock: 0,
      availableStock: 0,
      reservedStock: 0,
      soldStock: 0,
      damagedStock: 0,
      expiredStock: 0,
      lowStockThreshold: 10,
      servingSizeMl: DEFAULT_SERVING_ML,
      tankCapacityLitres: DEFAULT_TANK_LITRES,
    }));

  if (missingDocs.length > 0) {
    await Inventory.insertMany(missingDocs, { ordered: false }).catch(() => {});
  }
};

/**
 * Retrieve all inventories with product details, summary KPIs, and low-stock alerts.
 */
export const getOwnerInventorySummary = async () => {
  const products = await Product.find({}).select('_id').sort({ createdAt: 1 }).lean();
  await ensureMissingInventoriesForProducts(products.map((p) => p._id));

  const inventories = await Inventory.find({})
    .select('-movementHistory')
    .populate(
      'productId',
      'name category parentCategory pricingMode inventoryMode sku image currentPrice minPrice maxPrice status'
    )
    .sort({ createdAt: 1 })
    .lean();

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
  purchaseCost = 0,
  expiryDate = undefined,
  reason = 'Incoming stock replenishment',
  userId = null,
  userName = '',
}) => {
  ensureValidObjectId(productId);

  const product = await Product.findById(productId);
  if (!product) {
    throw new ApiError(404, 'Product not found.');
  }

  const existing = await ensureInventoryForProduct(productId);
  const isSodaTank = product.inventoryMode === 'soda_tank' || isPlanetSodaCategory(product.category);
  const servingMl = getServingMl(existing);
  const tankLitres = getTankLitres(existing);
  const maxServings = getTankCapacityServings(tankLitres, servingMl);
  const previousAvailable = existing.availableStock;

  if (isSodaTank && previousAvailable + quantity > maxServings) {
    const remainingServings = Math.max(0, maxServings - previousAvailable);
    if (remainingServings === 0) {
      throw new ApiError(
        400,
        `${product.name} tank is already full (${formatLitresLabel(previousAvailable, servingMl)} / ${tankLitres} L limit). Increase Tank Capacity first to add more soda.`
      );
    }
    throw new ApiError(
      400,
      `Cannot add ${formatLitresLabel(quantity, servingMl)} to ${product.name}. Tank limit is ${tankLitres} L (only ${formatLitresLabel(remainingServings, servingMl)} space left). Increase Tank Capacity first to exceed ${tankLitres} L.`
    );
  }

  const filterQuery = isSodaTank
    ? { productId, availableStock: { $lte: maxServings - quantity } }
    : { productId };

  const parsedExpiry =
    expiryDate === undefined
      ? undefined
      : expiryDate
        ? new Date(expiryDate)
        : null;

  const updateSet = {};
  if (parsedExpiry !== undefined) {
    updateSet.expiryDate =
      parsedExpiry && !Number.isNaN(parsedExpiry.getTime()) ? parsedExpiry : null;
  }

  const updated = await Inventory.findOneAndUpdate(
    filterQuery,
    {
      ...(Object.keys(updateSet).length > 0 ? { $set: updateSet } : {}),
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
              reason: reason || (isSodaTank ? 'Incoming soda replenishment' : 'Incoming POS stock replenishment'),
              performedBy: userId,
            },
          ],
          $slice: -100,
        },
      },
    },
    { new: true }
  ).populate('productId', 'name category parentCategory pricingMode inventoryMode image currentPrice status');

  if (!updated) {
    throw new ApiError(
      400,
      `Tank capacity limit (${tankLitres} L) reached for ${product.name}. Increase Tank Capacity first to add more soda.`
    );
  }

  await syncPriceAfterStockChange(productId, userId);

  const costNum = Math.round(Math.max(0, Number(purchaseCost || 0)) * 100) / 100;
  if (costNum > 0) {
    await PurchaseEntry.create({
      itemType: 'product',
      itemId: product._id,
      itemName: product.name,
      quantity,
      unit: isSodaTank ? 'servings' : 'pcs',
      purchaseCost: costNum,
      expiryDate: parsedExpiry && !Number.isNaN(parsedExpiry.getTime()) ? parsedExpiry : null,
      note: reason || (isSodaTank ? 'Soda stock purchase' : 'Product stock purchase'),
      purchasedBy: userId || null,
      purchasedByName: userName || '',
    });
  }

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
  const isSodaTank = product.inventoryMode === 'soda_tank' || isPlanetSodaCategory(product.category);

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

  const costNum = Math.round(Math.max(0, Number(purchaseCost || 0)) * 100) / 100;
  if (costNum > 0) {
    await PurchaseEntry.create({
      itemType: 'product',
      itemId: product._id,
      itemName: product.name,
      quantity,
      unit: isSodaTank ? 'servings' : 'pcs',
      purchaseCost: costNum,
      expiryDate: parsedExpiry && !Number.isNaN(parsedExpiry.getTime()) ? parsedExpiry : null,
      note: reason || (isSodaTank ? 'Soda stock purchase' : 'Product stock purchase'),
      purchasedBy: userId || null,
      purchasedByName: userName || '',
    });
  }

    const refreshed = await Inventory.findOne({ productId }).populate(
      'productId',
      'name category image currentPrice status'
    );
    emitInventoryUpdated(refreshed);
    return refreshed;
  }

  const currentServingMl = getServingMl(current);
  const currentTankLitres = getTankLitres(current);
  const targetServingMl =
    payload.servingSizeMl !== undefined
      ? Math.max(50, Math.round(Number(payload.servingSizeMl)))
      : currentServingMl;
  const targetTankLitres =
    payload.tankCapacityLitres !== undefined
      ? Number(payload.tankCapacityLitres)
      : currentTankLitres;

  if (
    (payload.tankCapacityLitres !== undefined || payload.servingSizeMl !== undefined) &&
    !isEvenServingVolume(targetTankLitres, targetServingMl)
  ) {
    throw new ApiError(
      400,
      `Tank capacity (${targetTankLitres} L) must divide evenly by ${targetServingMl} ml per serving.`
    );
  }

  const maxServings = getTankCapacityServings(targetTankLitres, targetServingMl);

  const setFields = {};
  const historyEntries = [];

  if (payload.expiryDate !== undefined) {
    if (!payload.expiryDate) {
      setFields.expiryDate = null;
    } else {
      const parsed = new Date(payload.expiryDate);
      setFields.expiryDate = Number.isNaN(parsed.getTime()) ? null : parsed;
    }
  }

  if (payload.availableStock !== undefined) {
    const newAvailable = payload.availableStock;
    if (isSodaTank && newAvailable > maxServings) {
      throw new ApiError(
        400,
        `Cannot set ${product.name} tank to ${formatLitresLabel(newAvailable, targetServingMl)}. Maximum tank capacity is ${targetTankLitres} L. Increase Tank Capacity first.`
      );
    }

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

  if (payload.tankCapacityLitres !== undefined || payload.servingSizeMl !== undefined) {
    const effectiveAvailable =
      payload.availableStock !== undefined ? payload.availableStock : current.availableStock;
    if (isSodaTank && effectiveAvailable > maxServings) {
      throw new ApiError(
        400,
        `Cannot set tank capacity to ${targetTankLitres} L while ${formatLitresLabel(effectiveAvailable, targetServingMl)} is in the tank. Reduce tank level first or set capacity at least ${formatLitresLabel(effectiveAvailable, targetServingMl)}.`
      );
    }

    setFields.tankCapacityLitres = targetTankLitres;
    setFields.servingSizeMl = targetServingMl;

    if (payload.availableStock === undefined) {
      historyEntries.push({
        type: 'ADJUSTMENT',
        quantityChange: 0,
        previousAvailable: current.availableStock,
        newAvailable: current.availableStock,
        reason:
          payload.reason ||
          `Updated tank capacity to ${targetTankLitres} L (${targetServingMl} ml serving)`,
        performedBy: userId,
      });
    }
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

  const costNum = Math.round(Math.max(0, Number(purchaseCost || 0)) * 100) / 100;
  if (costNum > 0) {
    await PurchaseEntry.create({
      itemType: 'product',
      itemId: product._id,
      itemName: product.name,
      quantity,
      unit: isSodaTank ? 'servings' : 'pcs',
      purchaseCost: costNum,
      expiryDate: parsedExpiry && !Number.isNaN(parsedExpiry.getTime()) ? parsedExpiry : null,
      note: reason || (isSodaTank ? 'Soda stock purchase' : 'Product stock purchase'),
      purchasedBy: userId || null,
      purchasedByName: userName || '',
    });
  }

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

/**
 * Deduct whole-product stock for an immediate SE POS counter sale.
 * Enforces tank stock on planet Sodas (`soda_tank`) and cleanly decrements/records sales on `retail_unit` items.
 */
export const deductWholeStockForPosSale = async (
  items,
  { userId = null, orderId = '', billNumber = '' } = {}
) => {
  const updatedList = [];

  for (const item of items) {
    const existingInv = await Inventory.findOne({ productId: item.productId }).select('expiryDate').lean();
    if (existingInv?.expiryDate) {
      const exp = new Date(existingInv.expiryDate);
      exp.setUTCHours(23, 59, 59, 999);
      if (Date.now() > exp.getTime()) {
        throw new ApiError(
          400,
          `${item.productName} is expired and cannot be sold. Remove expired stock from Inventory.`
        );
      }
    }

    const isSodaTank = Boolean(item.isSodaTank);
    const filter = isSodaTank
      ? { productId: item.productId, availableStock: { $gte: item.quantity } }
      : { productId: item.productId };

    const updated = await Inventory.findOneAndUpdate(
      filter,
      [
        {
          $set: {
            availableStock: {
              $max: [0, { $subtract: ['$availableStock', item.quantity] }],
            },
            soldStock: { $add: ['$soldStock', item.quantity] },
            history: {
              $slice: [
                {
                  $concatArrays: [
                    '$history',
                    [
                      {
                        type: 'FULFILLED',
                        quantityChange: {
                          $subtract: [
                            { $max: [0, { $subtract: ['$availableStock', item.quantity] }] },
                            '$availableStock',
                          ],
                        },
                        previousAvailable: '$availableStock',
                        newAvailable: {
                          $max: [0, { $subtract: ['$availableStock', item.quantity] }],
                        },
                        reason: `SE POS Bill ${billNumber || orderId}`.trim(),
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
      { new: true }
    );

    if (!updated) {
      throw new ApiError(
        400,
        `Insufficient soda tank stock for ${item.productName}. Please refill Soda Stock first.`
      );
    }

    updatedList.push(updated);
    emitInventoryUpdated(updated);
  }

  return updatedList;
};
