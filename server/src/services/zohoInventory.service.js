import mongoose from 'mongoose';
import Inventory from '../models/Inventory.js';
import Order from '../models/Order.js';
import Product from '../models/Product.js';
import ZohoConnection from '../models/ZohoConnection.js';
import ZohoSyncLog from '../models/ZohoSyncLog.js';
import { emitInventoryUpdated } from '../sockets/socket.js';
import { ApiError } from '../utils/ApiError.js';
import { ensureInventoryForProduct } from './inventory.service.js';
import { fetchZohoItemById, fetchZohoItems } from './zohoProduct.service.js';

const DEFAULT_SERVING_ML = 250;
const DEFAULT_TANK_LITRES = 16;

const LITRE_UNITS = new Set(['l', 'lt', 'ltr', 'ltrs', 'litre', 'litres', 'liter', 'liters']);
const ML_UNITS = new Set(['ml', 'millilitre', 'millilitres', 'milliliter', 'milliliters']);

const writeInventorySyncLog = async ({
  direction = 'zoho_to_sx',
  status = 'success',
  message = '',
  details = null,
  performedBy = null,
}) => {
  try {
    await ZohoSyncLog.create({
      direction,
      entityType: 'inventory',
      status,
      message,
      details,
      performedBy,
    });
  } catch (err) {
    console.warn('[ZOHO][INVENTORY LOG] Failed to write sync log:', err.message);
  }
};

const resolveUnitMode = (unit = '', configuredMode = 'auto') => {
  if (configuredMode && configuredMode !== 'auto') {
    return configuredMode;
  }
  const cleanUnit = String(unit || '').trim().toLowerCase();
  if (LITRE_UNITS.has(cleanUnit)) return 'litres';
  if (ML_UNITS.has(cleanUnit)) return 'ml';
  return 'servings';
};

/**
 * Convert a Zoho POS quantity into Snack Exchange whole servings (250 ml default).
 */
export const convertZohoQuantityToServings = (
  rawQty,
  { unit = '', unitMode = 'auto', servingSizeMl = DEFAULT_SERVING_ML } = {}
) => {
  const numeric = Number(rawQty);
  if (!Number.isFinite(numeric) || numeric <= 0) {
    return 0;
  }

  const effectiveServingMl = Math.max(50, Math.round(Number(servingSizeMl || DEFAULT_SERVING_ML)));
  const mode = resolveUnitMode(unit, unitMode);

  if (mode === 'litres') {
    return Math.max(0, Math.round((numeric * 1000) / effectiveServingMl));
  }
  if (mode === 'ml') {
    return Math.max(0, Math.round(numeric / effectiveServingMl));
  }
  return Math.max(0, Math.round(numeric));
};

const syncPriceSafe = async (productId, userId = null) => {
  try {
    const { evaluateAndAdjustPrice } = await import('./pricing.service.js');
    await evaluateAndAdjustPrice(productId, {
      evaluatedBy: 'INVENTORY_EVENT',
      userId,
    });
  } catch (err) {
    console.warn(`[ZOHO][INVENTORY PRICING] Skipped price sync for ${productId}:`, err.message);
  }
};

/**
 * Compute active Snack Exchange reserved servings not yet pushed to Zoho as Sales Orders
 * so inventory sync never wipes or double-deducts open pickup reservations.
 */
const getUnpushedReservedByProduct = async (productIds = []) => {
  if (!productIds.length) return new Map();

  const rows = await Order.aggregate([
    {
      $match: {
        orderStatus: { $in: ['pending', 'confirmed', 'ready_for_collection'] },
        $or: [
          { zohoSalesOrderId: { $exists: false } },
          { zohoSalesOrderId: null },
          { zohoSalesOrderId: '' },
        ],
      },
    },
    { $unwind: '$items' },
    {
      $match: {
        'items.productId': {
          $in: productIds.map((id) => new mongoose.Types.ObjectId(id)),
        },
      },
    },
    {
      $group: {
        _id: '$items.productId',
        reservedQty: { $sum: '$items.quantity' },
      },
    },
  ]);

  return new Map(rows.map((row) => [String(row._id), Number(row.reservedQty || 0)]));
};

/**
 * List Zoho POS inventory sync state across all Snack Exchange drinks + recent logs.
 */
export const getZohoInventoryStatus = async () => {
  const [products, inventoryLogs, connection] = await Promise.all([
    Product.find({}).sort({ createdAt: 1 }).lean(),
    ZohoSyncLog.find({ entityType: 'inventory' })
      .populate('performedBy', 'name email')
      .sort({ createdAt: -1 })
      .limit(15)
      .lean(),
    ZohoConnection.findOne({ key: 'global' }).lean(),
  ]);

  await Promise.all(products.map((p) => ensureInventoryForProduct(p._id)));

  const inventories = await Inventory.find({})
    .select('-history')
    .lean();
  const invMap = new Map(inventories.map((inv) => [String(inv.productId), inv]));

  const items = products.map((product) => {
    const inv = invMap.get(String(product._id)) || {};
    const status = !product.zohoItemId
      ? 'unmapped'
      : inv.zohoInventorySyncStatus || 'unmapped';

    return {
      productId: String(product._id),
      name: product.name,
      category: product.category,
      sku: product.sku || '',
      zohoItemId: product.zohoItemId || '',
      zohoItemName: product.zohoItemName || '',
      availableStock: inv.availableStock ?? 0,
      reservedStock: inv.reservedStock ?? 0,
      soldStock: inv.soldStock ?? 0,
      servingSizeMl: inv.servingSizeMl || DEFAULT_SERVING_ML,
      tankCapacityLitres: inv.tankCapacityLitres || DEFAULT_TANK_LITRES,
      zohoTrackInventory: inv.zohoTrackInventory ?? null,
      zohoStockOnHand: inv.zohoStockOnHand ?? null,
      zohoAvailableStock: inv.zohoAvailableStock ?? null,
      zohoUnit: inv.zohoUnit || product.zohoUnit || '',
      zohoUnitMode: inv.zohoUnitMode || 'auto',
      resolvedUnitMode: resolveUnitMode(
        inv.zohoUnit || product.zohoUnit || '',
        inv.zohoUnitMode || 'auto'
      ),
      zohoLastSyncedAvailable: inv.zohoLastSyncedAvailable ?? null,
      zohoLastInventorySyncedAt: inv.zohoLastInventorySyncedAt || null,
      zohoInventorySyncStatus: status,
      zohoInventorySyncNote: inv.zohoInventorySyncNote || '',
    };
  });

  const mappedItems = items.filter((item) => Boolean(item.zohoItemId));
  const summary = {
    totalProducts: items.length,
    mappedCount: mappedItems.length,
    syncedCount: mappedItems.filter((i) => i.zohoInventorySyncStatus === 'synced').length,
    untrackedCount: mappedItems.filter((i) => i.zohoInventorySyncStatus === 'untracked').length,
    capacitySkippedCount: mappedItems.filter(
      (i) => i.zohoInventorySyncStatus === 'skipped_capacity'
    ).length,
    errorCount: mappedItems.filter((i) => i.zohoInventorySyncStatus === 'error').length,
    lastInventorySyncAt: connection?.lastInventorySyncAt || null,
  };

  return { summary, items, logs: inventoryLogs };
};

/**
 * Update unit conversion mode (`auto`, `servings`, `litres`, `ml`) for a drink's Zoho inventory sync.
 */
export const updateInventoryUnitMode = async (
  productId,
  unitMode,
  actingUser = null
) => {
  if (!mongoose.Types.ObjectId.isValid(productId)) {
    throw new ApiError(400, 'Invalid product ID format.');
  }

  const product = await Product.findById(productId);
  if (!product) {
    throw new ApiError(404, 'Snack Exchange product not found.');
  }

  await ensureInventoryForProduct(productId);
  const updated = await Inventory.findOneAndUpdate(
    { productId },
    { $set: { zohoUnitMode: unitMode } },
    { new: true }
  ).select('-history');

  await writeInventorySyncLog({
    direction: 'zoho_to_sx',
    status: 'success',
    message: `Set Zoho stock unit conversion mode for "${product.name}" to "${unitMode}"`,
    details: { productId: String(product._id), unitMode },
    performedBy: actingUser?._id || null,
  });

  const status = await getZohoInventoryStatus();
  return { inventory: updated, ...status };
};

/**
 * Synchronize physical stock levels from Zoho POS -> Snack Exchange (read-only on Zoho POS).
 * Enforces tank capacity limits unless `expandCapacityIfExceeded === true`.
 */
export const syncInventoryFromZoho = async (
  actingUser = null,
  { productId = '', productIds = [], expandCapacityIfExceeded = false } = {}
) => {
  const targetIds = [
    ...(productId ? [productId] : []),
    ...(Array.isArray(productIds) ? productIds : []),
  ].filter(Boolean);

  for (const id of targetIds) {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new ApiError(400, `Invalid product ID: ${id}`);
    }
  }

  const query = { zohoItemId: { $exists: true, $nin: [null, ''] } };
  if (targetIds.length > 0) {
    query._id = { $in: targetIds };
  }

  const mappedProducts = await Product.find(query).sort({ createdAt: 1 });
  if (mappedProducts.length === 0) {
    throw new ApiError(
      400,
      targetIds.length > 0
        ? 'Selected drink is not mapped to a Zoho POS item yet.'
        : 'No Zoho-mapped drinks found. Link at least one drink in Phase 3 first.'
    );
  }

  // Fetch item stock: single-item sync calls GET /items/{id} directly; bulk uses paginated GET /items
  const remoteItemById = new Map();
  if (mappedProducts.length === 1) {
    const singleItem = await fetchZohoItemById(mappedProducts[0].zohoItemId);
    remoteItemById.set(singleItem.zohoItemId, singleItem);
  } else {
    let bulkItems = [];
    try {
      bulkItems = await fetchZohoItems();
    } catch (err) {
      await writeInventorySyncLog({
        direction: 'zoho_to_sx',
        status: 'failed',
        message: `Inventory sync failed while fetching Zoho items: ${err.message}`,
        performedBy: actingUser?._id || null,
      });
      throw err;
    }
    for (const item of bulkItems) {
      remoteItemById.set(item.zohoItemId, item);
    }
  }

  const unpushedReservedMap = await getUnpushedReservedByProduct(
    mappedProducts.map((p) => String(p._id))
  );

  const now = new Date();
  let updatedCount = 0;
  let unchangedCount = 0;
  let untrackedCount = 0;
  let capacitySkippedCount = 0;
  let errorCount = 0;
  const issueDetails = [];

  for (const product of mappedProducts) {
    const existingInv = await ensureInventoryForProduct(product._id);

    let zohoItem = remoteItemById.get(product.zohoItemId) || null;
    try {
      // Ensure full stock fields from item detail endpoint if list omitted stock/track flag
      if (
        !zohoItem ||
        (zohoItem.trackInventory === null &&
          zohoItem.availableStock === null &&
          zohoItem.stockOnHand === null)
      ) {
        zohoItem = await fetchZohoItemById(product.zohoItemId);
      }
    } catch (err) {
      errorCount += 1;
      issueDetails.push({ productId: String(product._id), name: product.name, reason: err.message });
      await Inventory.findByIdAndUpdate(existingInv._id, {
        $set: {
          zohoInventorySyncStatus: 'error',
          zohoInventorySyncNote: err.message,
          zohoLastInventorySyncedAt: now,
        },
      });
      continue;
    }

    const zohoUnit = zohoItem.unit || product.zohoUnit || '';
    const zohoAvailable =
      zohoItem.availableStock !== null ? zohoItem.availableStock : zohoItem.stockOnHand;

    // Protect local tank if inventory tracking is disabled for the item inside Zoho POS
    if (zohoItem.trackInventory === false || zohoAvailable === null) {
      untrackedCount += 1;
      const reason =
        zohoItem.trackInventory === false
          ? 'Track Inventory is disabled for this item in Zoho POS.'
          : 'Zoho POS did not return a stock count for this item.';
      issueDetails.push({ productId: String(product._id), name: product.name, reason });

      await Inventory.findByIdAndUpdate(existingInv._id, {
        $set: {
          zohoTrackInventory: zohoItem.trackInventory,
          zohoStockOnHand: zohoItem.stockOnHand,
          zohoAvailableStock: zohoItem.availableStock,
          zohoUnit,
          zohoInventorySyncStatus: 'untracked',
          zohoInventorySyncNote: reason,
          zohoLastInventorySyncedAt: now,
        },
      });
      continue;
    }

    const servingSizeMl = Math.max(50, Math.round(Number(existingInv.servingSizeMl || DEFAULT_SERVING_ML)));
    const zohoServings = convertZohoQuantityToServings(zohoAvailable, {
      unit: zohoUnit,
      unitMode: existingInv.zohoUnitMode || 'auto',
      servingSizeMl,
    });

    const unpushedReserved = Math.min(
      existingInv.reservedStock,
      unpushedReservedMap.get(String(product._id)) || 0
    );
    const targetAvailable = Math.max(0, zohoServings - unpushedReserved);

    const currentTankLitres = Number(existingInv.tankCapacityLitres || DEFAULT_TANK_LITRES);
    const maxTankServings = Math.max(
      1,
      Math.round((currentTankLitres * 1000) / servingSizeMl)
    );

    let nextTankLitres = currentTankLitres;
    if (targetAvailable > maxTankServings) {
      if (!expandCapacityIfExceeded) {
        capacitySkippedCount += 1;
        const targetLitres = Number(((targetAvailable * servingSizeMl) / 1000).toFixed(2));
        const reason = `Zoho stock (${targetLitres} L / ${targetAvailable} servings) exceeds Tank Capacity (${currentTankLitres} L). Increase Tank Capacity or enable capacity expansion.`;
        issueDetails.push({ productId: String(product._id), name: product.name, reason });

        await Inventory.findByIdAndUpdate(existingInv._id, {
          $set: {
            zohoTrackInventory: zohoItem.trackInventory,
            zohoStockOnHand: zohoItem.stockOnHand,
            zohoAvailableStock: zohoItem.availableStock,
            zohoUnit,
            zohoInventorySyncStatus: 'skipped_capacity',
            zohoInventorySyncNote: reason,
            zohoLastInventorySyncedAt: now,
          },
        });
        continue;
      }

      nextTankLitres = Number(((targetAvailable * servingSizeMl) / 1000).toFixed(3));
    }

    const delta = targetAvailable - existingInv.availableStock;
    const recalculatedTotal =
      targetAvailable +
      existingInv.reservedStock +
      existingInv.soldStock +
      existingInv.damagedStock +
      existingInv.expiredStock;

    const setFields = {
      zohoTrackInventory: zohoItem.trackInventory ?? true,
      zohoStockOnHand: zohoItem.stockOnHand,
      zohoAvailableStock: zohoItem.availableStock,
      zohoUnit,
      zohoLastSyncedAvailable: targetAvailable,
      zohoLastInventorySyncedAt: now,
      zohoInventorySyncStatus: 'synced',
      zohoInventorySyncNote:
        delta === 0
          ? 'In sync with Zoho POS'
          : `Adjusted by ${delta > 0 ? '+' : ''}${delta} serving(s) from Zoho POS`,
    };

    const updateQuery = { $set: setFields };

    if (delta !== 0) {
      setFields.availableStock = targetAvailable;
      setFields.totalStock = recalculatedTotal;
      if (nextTankLitres !== currentTankLitres) {
        setFields.tankCapacityLitres = nextTankLitres;
      }

      updateQuery.$push = {
        history: {
          $each: [
            {
              type: 'ADJUSTMENT',
              quantityChange: delta,
              previousAvailable: existingInv.availableStock,
              newAvailable: targetAvailable,
              reason: `Synced from Zoho POS (Zoho available: ${zohoAvailable}${zohoUnit ? ` ${zohoUnit}` : ''})`,
              performedBy: actingUser?._id || null,
              referenceId: `zoho_inv:${product.zohoItemId}`,
            },
          ],
          $slice: -100,
        },
      };
    }

    const savedInv = await Inventory.findOneAndUpdate(
      { _id: existingInv._id },
      updateQuery,
      { new: true }
    ).populate('productId', 'name category image currentPrice status');

    if (delta !== 0) {
      updatedCount += 1;
      await syncPriceSafe(product._id, actingUser?._id || null);
      emitInventoryUpdated(savedInv);
    } else {
      unchangedCount += 1;
    }
  }

  await ZohoConnection.findOneAndUpdate(
    { key: 'global' },
    { $set: { lastInventorySyncAt: now, lastSyncAt: now } }
  );

  const hasIssues = untrackedCount > 0 || capacitySkippedCount > 0 || errorCount > 0;
  const logStatus =
    errorCount === mappedProducts.length
      ? 'failed'
      : hasIssues
        ? 'partial'
        : 'success';

  const summaryMsg = `Synced inventory for ${mappedProducts.length} mapped drink(s): ${updatedCount} adjusted, ${unchangedCount} unchanged${untrackedCount ? `, ${untrackedCount} untracked in Zoho` : ''}${capacitySkippedCount ? `, ${capacitySkippedCount} skipped (tank capacity)` : ''}${errorCount ? `, ${errorCount} failed` : ''}.`;

  await writeInventorySyncLog({
    direction: 'zoho_to_sx',
    status: logStatus,
    message: summaryMsg,
    details: {
      totalSyncedInput: mappedProducts.length,
      updatedCount,
      unchangedCount,
      untrackedCount,
      capacitySkippedCount,
      errorCount,
      issues: issueDetails.slice(0, 10),
    },
    performedBy: actingUser?._id || null,
  });

  const statusPayload = await getZohoInventoryStatus();
  return {
    message: summaryMsg,
    syncResult: {
      checked: mappedProducts.length,
      updated: updatedCount,
      unchanged: unchangedCount,
      untracked: untrackedCount,
      skippedCapacity: capacitySkippedCount,
      errors: errorCount,
      issues: issueDetails,
    },
    ...statusPayload,
  };
};
