import mongoose from 'mongoose';
import Product, {
  isPlanetSodaCategory,
  resolveParentCategory,
} from '../models/Product.js';
import ZohoSyncLog from '../models/ZohoSyncLog.js';
import { ApiError } from '../utils/ApiError.js';
import { ensureInventoryForProduct } from './inventory.service.js';
import { ensurePriceConfigForProduct } from './pricing.service.js';
import { zohoApiRequest } from './zohoAuth.service.js';

const MAX_ITEM_PAGES = 10;

const parseOptionalNumber = (value) => {
  if (value === undefined || value === null || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

const normalizeZohoItem = (raw = {}) => {
  const zohoItemId = raw.item_id ? String(raw.item_id).trim() : '';
  const name = String(raw.name || '').trim();
  const sku = raw.sku ? String(raw.sku).trim().toUpperCase() : '';
  const rateNum = parseOptionalNumber(raw.rate);
  const stockOnHand = parseOptionalNumber(raw.stock_on_hand);
  const availableStock =
    parseOptionalNumber(raw.available_stock) ??
    parseOptionalNumber(raw.actual_available_stock);
  const committedStock = parseOptionalNumber(raw.committed_stock);

  return {
    zohoItemId,
    name,
    sku,
    rate: rateNum !== null && rateNum >= 0 ? rateNum : null,
    unit: String(raw.unit || '').trim(),
    category: String(raw.category_name || 'Gourmet & Bespoke Foods').trim() || 'Gourmet & Bespoke Foods',
    description: String(raw.description || '').trim(),
    status: raw.status === 'inactive' ? 'inactive' : 'active',
    trackInventory:
      typeof raw.track_inventory === 'boolean' ? raw.track_inventory : null,
    stockOnHand,
    availableStock,
    committedStock,
  };
};

const writeProductSyncLog = async ({
  direction = 'zoho_to_sx',
  status = 'success',
  message = '',
  details = null,
  performedBy = null,
}) => {
  try {
    await ZohoSyncLog.create({
      direction,
      entityType: 'product',
      status,
      message,
      details,
      performedBy,
    });
  } catch (err) {
    console.warn('[ZOHO][PRODUCT LOG] Failed to write sync log:', err.message);
  }
};

/**
 * Fetch items from Zoho POS (`GET /items`) across pages cleanly (read-only).
 */
export const fetchZohoItems = async ({ searchText = '' } = {}) => {
  const allItems = [];
  let page = 1;
  let hasMore = true;

  while (hasMore && page <= MAX_ITEM_PAGES) {
    const payload = await zohoApiRequest({
      method: 'GET',
      path: '/items',
      params: {
        page,
        per_page: 200,
        ...(searchText?.trim() ? { search_text: searchText.trim() } : {}),
      },
    });

    const pageItems = Array.isArray(payload?.items) ? payload.items : [];
    for (const raw of pageItems) {
      const normalized = normalizeZohoItem(raw);
      if (normalized.zohoItemId && normalized.name) {
        allItems.push(normalized);
      }
    }

    hasMore = Boolean(payload?.page_context?.has_more_page) && pageItems.length > 0;
    page += 1;
  }

  return allItems;
};

/**
 * Fetch a single Zoho POS item by item_id to verify mapping before saving.
 */
export const fetchZohoItemById = async (zohoItemId) => {
  const cleanId = String(zohoItemId || '').trim();
  if (!cleanId) {
    throw new ApiError(400, 'Zoho Item ID is required.');
  }

  const payload = await zohoApiRequest({
    method: 'GET',
    path: `/items/${encodeURIComponent(cleanId)}`,
  });

  if (!payload?.item?.item_id) {
    throw new ApiError(404, `Zoho POS item ${cleanId} was not found.`);
  }

  return normalizeZohoItem(payload.item);
};

/**
 * List Snack Exchange products with SKU & Zoho POS mapping metadata + recent product sync logs.
 */
export const listZohoProductMappings = async () => {
  const [products, productLogs] = await Promise.all([
    Product.find({}).sort({ createdAt: 1 }).lean(),
    ZohoSyncLog.find({ entityType: 'product' })
      .populate('performedBy', 'name email')
      .sort({ createdAt: -1 })
      .limit(15)
      .lean(),
  ]);

  const mappedCount = products.filter((p) => Boolean(p.zohoItemId)).length;
  const conflictCount = products.filter((p) => p.zohoSyncStatus === 'conflict').length;
  const lastProductSyncAt =
    productLogs.find((l) => l.status === 'success' || l.status === 'partial')?.createdAt || null;

  return {
    summary: {
      totalProducts: products.length,
      mappedCount,
      unmappedCount: Math.max(0, products.length - mappedCount),
      conflictCount,
      lastProductSyncAt,
    },
    products,
    logs: productLogs,
  };
};

/**
 * Read live Zoho POS items and annotate which Snack Exchange drink each item links to.
 */
export const listRemoteZohoItemsWithMapping = async ({ searchText = '' } = {}) => {
  const [zohoItems, products] = await Promise.all([
    fetchZohoItems({ searchText }),
    Product.find({}).select('name sku zohoItemId currentPrice').lean(),
  ]);

  const byZohoId = new Map(
    products.filter((p) => p.zohoItemId).map((p) => [p.zohoItemId, p])
  );
  const bySku = new Map(products.filter((p) => p.sku).map((p) => [p.sku.toUpperCase(), p]));

  return zohoItems.map((item) => {
    const matched =
      byZohoId.get(item.zohoItemId) || (item.sku ? bySku.get(item.sku.toUpperCase()) : null);
    return {
      ...item,
      mappedProductId: matched?._id ? String(matched._id) : '',
      mappedProductName: matched?.name || '',
      mappedSku: matched?.sku || '',
    };
  });
};

/**
 * Synchronize Zoho POS products -> Snack Exchange without overwriting dynamic ₹25–₹35 pricing.
 */
export const syncProductsFromZoho = async (actingUser = null, { importNew = false } = {}) => {
  let zohoItems = [];
  try {
    zohoItems = await fetchZohoItems();
  } catch (err) {
    await writeProductSyncLog({
      direction: 'zoho_to_sx',
      status: 'failed',
      message: `Product sync failed while fetching Zoho items: ${err.message}`,
      performedBy: actingUser?._id || null,
    });
    throw err;
  }

  const existingProducts = await Product.find({}).sort({ createdAt: 1 });
  const byZohoId = new Map();
  const bySku = new Map();
  const byName = new Map();

  for (const p of existingProducts) {
    if (p.zohoItemId) byZohoId.set(p.zohoItemId, p);
    if (p.sku) bySku.set(p.sku.toUpperCase(), p);
    byName.set(p.name.trim().toLowerCase(), p);
  }

  const now = new Date();
  let matched = 0;
  let updated = 0;
  let created = 0;
  let skipped = 0;
  const conflicts = [];

  for (const item of zohoItems) {
    const existing =
      byZohoId.get(item.zohoItemId) ||
      (item.sku ? bySku.get(item.sku) : null) ||
      byName.get(item.name.toLowerCase()) ||
      null;

    if (existing) {
      matched += 1;

      // Prevent stealing a zohoItemId or sku already mapped to a different drink
      const zohoOwner = byZohoId.get(item.zohoItemId);
      if (zohoOwner && zohoOwner._id.toString() !== existing._id.toString()) {
        conflicts.push({
          zohoItemId: item.zohoItemId,
          zohoName: item.name,
          reason: `Zoho Item ID ${item.zohoItemId} is already linked to "${zohoOwner.name}".`,
        });
        continue;
      }

      let skuConflict = false;
      if (item.sku) {
        const skuOwner = bySku.get(item.sku);
        if (skuOwner && skuOwner._id.toString() !== existing._id.toString()) {
          skuConflict = true;
          conflicts.push({
            zohoItemId: item.zohoItemId,
            zohoName: item.name,
            sku: item.sku,
            reason: `SKU ${item.sku} is already assigned to "${skuOwner.name}".`,
          });
        }
      }

      const targetCategory = item.category || existing.category || 'planet Sodas';
      const isSoda = isPlanetSodaCategory(targetCategory);

      existing.zohoItemId = item.zohoItemId;
      existing.zohoItemName = item.name;
      existing.zohoPosSellingPrice = item.rate;
      existing.zohoUnit = item.unit;
      if (item.category) {
        existing.category = item.category.slice(0, 50);
        existing.parentCategory = resolveParentCategory(existing.category);
      }
      if (!isSoda && item.rate !== null && item.rate >= 1) {
        existing.pricingMode = 'fixed_pos';
        existing.inventoryMode = 'retail_unit';
        existing.minPrice = item.rate;
        existing.maxPrice = item.rate;
        existing.currentPrice = item.rate;
      }
      if (item.sku && !skuConflict) {
        existing.sku = item.sku;
        bySku.set(item.sku, existing);
      }
      existing.zohoSyncStatus = skuConflict ? 'conflict' : 'synced';
      existing.zohoLastSyncedAt = now;

      await existing.save();
      byZohoId.set(item.zohoItemId, existing);
      updated += 1;
      continue;
    }

    if (!importNew || item.status !== 'active') {
      skipped += 1;
      continue;
    }

    const importedCategory = (item.category || 'MRP Items').slice(0, 50);
    const isSoda = isPlanetSodaCategory(importedCategory);
    const posRate = item.rate !== null && item.rate >= 1 ? item.rate : 25;
    const rawDesc =
      item.description.length >= 5
        ? item.description.slice(0, 500)
        : `${item.name} (${importedCategory}) imported from Zoho POS`.slice(0, 500);

    const newProduct = await Product.create({
      name: item.name.slice(0, 60),
      description: rawDesc,
      category: importedCategory,
      parentCategory: resolveParentCategory(importedCategory),
      pricingMode: isSoda ? 'dynamic_soda' : 'fixed_pos',
      inventoryMode: isSoda ? 'soda_tank' : 'retail_unit',
      currentPrice: isSoda ? 25 : posRate,
      minPrice: isSoda ? 25 : posRate,
      maxPrice: isSoda ? 35 : posRate,
      status: 'active',
      sku: item.sku || undefined,
      zohoItemId: item.zohoItemId,
      zohoItemName: item.name,
      zohoPosSellingPrice: item.rate,
      zohoUnit: item.unit,
      zohoSyncStatus: 'synced',
      zohoLastSyncedAt: now,
    });

    const [createdInv] = await Promise.all([
      ensureInventoryForProduct(newProduct._id),
      ensurePriceConfigForProduct(newProduct),
    ]);

    const importedStock = item.availableStock ?? item.stockOnHand;
    if (importedStock !== null && importedStock > 0) {
      createdInv.availableStock = Math.max(0, Math.round(importedStock));
      createdInv.totalStock = createdInv.availableStock;
      createdInv.history.push({
        type: 'INITIAL_STOCK',
        quantityChange: createdInv.availableStock,
        previousAvailable: 0,
        newAvailable: createdInv.availableStock,
        reason: 'Imported opening stock from Zoho POS',
      });
      await createdInv.save();
    }

    byZohoId.set(item.zohoItemId, newProduct);
    if (newProduct.sku) bySku.set(newProduct.sku, newProduct);
    byName.set(newProduct.name.trim().toLowerCase(), newProduct);
    created += 1;
  }

  const summary = {
    fetched: zohoItems.length,
    matched,
    updated,
    created,
    skipped,
    conflicts,
  };

  const logStatus = conflicts.length > 0 ? 'partial' : 'success';
  const msg = `Synced ${zohoItems.length} Zoho item(s): ${updated} linked/updated, ${created} imported, ${skipped} skipped${conflicts.length ? `, ${conflicts.length} conflict(s)` : ''}.`;

  await writeProductSyncLog({
    direction: 'zoho_to_sx',
    status: logStatus,
    message: msg,
    details: summary,
    performedBy: actingUser?._id || null,
  });

  const overview = await listZohoProductMappings();
  return {
    message: msg,
    syncResult: summary,
    ...overview,
  };
};

/**
 * Explicitly map (or unlink) a Snack Exchange product to a Zoho POS item ID & SKU.
 */
export const mapProductToZohoItem = async (
  productId,
  { zohoItemId = '', sku } = {},
  actingUser = null
) => {
  if (!mongoose.Types.ObjectId.isValid(productId)) {
    throw new ApiError(400, 'Invalid product ID format.');
  }

  const product = await Product.findById(productId);
  if (!product) {
    throw new ApiError(404, 'Snack Exchange product not found.');
  }

  const cleanZohoId = String(zohoItemId || '').trim();
  let normalizedSku =
    sku !== undefined ? (String(sku).trim() ? String(sku).trim().toUpperCase() : undefined) : product.sku;

  if (normalizedSku) {
    const skuConflict = await Product.findOne({
      _id: { $ne: product._id },
      sku: normalizedSku,
    });
    if (skuConflict) {
      throw new ApiError(
        409,
        `SKU "${normalizedSku}" is already assigned to "${skuConflict.name}".`
      );
    }
  }

  if (!cleanZohoId) {
    product.zohoItemId = undefined;
    product.zohoItemName = '';
    product.zohoPosSellingPrice = null;
    product.zohoUnit = '';
    product.zohoSyncStatus = 'unmapped';
    product.zohoLastSyncedAt = null;
    if (sku !== undefined) {
      product.sku = normalizedSku;
    }
    await product.save();

    await writeProductSyncLog({
      direction: 'zoho_to_sx',
      status: 'success',
      message: `Unlinked "${product.name}" from Zoho POS`,
      details: { productId: product._id.toString(), sku: product.sku || '' },
      performedBy: actingUser?._id || null,
    });

    const overview = await listZohoProductMappings();
    return { product: product.toJSON(), ...overview };
  }

  const existingOwner = await Product.findOne({
    _id: { $ne: product._id },
    zohoItemId: cleanZohoId,
  });
  if (existingOwner) {
    throw new ApiError(
      409,
      `Zoho Item ID ${cleanZohoId} is already linked to "${existingOwner.name}".`
    );
  }

  const zohoItem = await fetchZohoItemById(cleanZohoId);
  if (!normalizedSku && zohoItem.sku) {
    const zohoSkuOwner = await Product.findOne({
      _id: { $ne: product._id },
      sku: zohoItem.sku,
    });
    if (!zohoSkuOwner) {
      normalizedSku = zohoItem.sku;
    }
  }

  product.zohoItemId = zohoItem.zohoItemId;
  product.zohoItemName = zohoItem.name;
  product.zohoPosSellingPrice = zohoItem.rate;
  product.zohoUnit = zohoItem.unit;
  product.sku = normalizedSku;
  product.zohoSyncStatus = 'synced';
  product.zohoLastSyncedAt = new Date();
  await product.save();

  await writeProductSyncLog({
    direction: 'zoho_to_sx',
    status: 'success',
    message: `Mapped "${product.name}" → Zoho item "${zohoItem.name}" (${zohoItem.zohoItemId})`,
    details: {
      productId: product._id.toString(),
      zohoItemId: zohoItem.zohoItemId,
      sku: product.sku || '',
      zohoPosSellingPrice: zohoItem.rate,
    },
    performedBy: actingUser?._id || null,
  });

  const overview = await listZohoProductMappings();
  return { product: product.toJSON(), ...overview };
};
