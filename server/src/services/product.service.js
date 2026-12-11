import mongoose from 'mongoose';
import Product from '../models/Product.js';
import Inventory from '../models/Inventory.js';
import PriceConfig from '../models/PriceConfig.js';
import PriceHistory from '../models/PriceHistory.js';
import { ensureInventoryForProduct } from './inventory.service.js';
import { ensurePriceConfigForProduct } from './pricing.service.js';
import { ApiError } from '../utils/ApiError.js';

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const ensureValidObjectId = (id) => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(400, 'Invalid product ID format.');
  }
};

const attachMarketMetadata = (productDoc, inventoryDoc, configDoc, latestHistoryDoc) => {
  const productObj = productDoc.toJSON ? productDoc.toJSON() : { ...productDoc };
  const availableStock = inventoryDoc?.availableStock ?? 0;
  const lowStockThreshold = inventoryDoc?.lowStockThreshold ?? 10;
  const piecesSold = (inventoryDoc?.soldStock ?? 0) + (inventoryDoc?.reservedStock ?? 0);
  const isLowStock = availableStock > 0 && availableStock <= lowStockThreshold;
  const demandState = availableStock <= lowStockThreshold ? 'HIGH' : configDoc?.currentDemandState || 'NORMAL';

  const delta = latestHistoryDoc
    ? Math.round((latestHistoryDoc.newPrice - latestHistoryDoc.previousPrice) * 100) / 100
    : 0;

  return {
    ...productObj,
    stock: {
      availableStock,
      lowStockThreshold,
      piecesSold,
      inStock: availableStock > 0,
      isLowStock,
      isOutOfStock: availableStock === 0,
    },
    pricing: {
      demandState,
      delta,
      direction: delta > 0 ? 'up' : delta < 0 ? 'down' : 'neutral',
      lastChangeType: latestHistoryDoc?.changeType || 'INITIAL',
      lastChangedAt: latestHistoryDoc?.createdAt || productObj.updatedAt,
    },
  };
};

/**
 * List products with optional status, search, and category filters.
 */
export const listProducts = async ({
  includeInactive = false,
  status = '',
  search = '',
  category = '',
} = {}) => {
  const filter = {};

  if (!includeInactive) {
    filter.status = 'active';
  } else if (status === 'active' || status === 'inactive') {
    filter.status = status;
  }

  if (category && category.toLowerCase() !== 'all') {
    filter.category = category.trim();
  }

  if (search && search.trim()) {
    const pattern = new RegExp(escapeRegex(search.trim()), 'i');
    filter.$or = [
      { name: pattern },
      { sku: pattern },
      { description: pattern },
      { category: pattern },
    ];
  }

  const products = await Product.find(filter).sort({ createdAt: 1 });
  const productIds = products.map((p) => p._id);

  const [inventories, configs, latestHistories] = await Promise.all([
    Inventory.find({ productId: { $in: productIds } }),
    PriceConfig.find({ productId: { $in: productIds } }),
    PriceHistory.aggregate([
      { $match: { productId: { $in: productIds } } },
      { $sort: { createdAt: -1 } },
      { $group: { _id: '$productId', doc: { $first: '$$ROOT' } } },
    ]),
  ]);

  const invMap = new Map(inventories.map((inv) => [inv.productId.toString(), inv]));
  const cfgMap = new Map(configs.map((cfg) => [cfg.productId.toString(), cfg]));
  const histMap = new Map(latestHistories.map((h) => [h._id.toString(), h.doc]));

  return products.map((product) => {
    const idStr = product._id.toString();
    return attachMarketMetadata(
      product,
      invMap.get(idStr),
      cfgMap.get(idStr),
      histMap.get(idStr)
    );
  });
};

/**
 * Retrieve a single product by ID.
 */
export const getProductById = async (productId, { includeInactive = false } = {}) => {
  ensureValidObjectId(productId);

  const product = await Product.findById(productId);
  if (!product || (!includeInactive && product.status !== 'active')) {
    throw new ApiError(404, 'Product not found.');
  }

  const [inventory, config, latestHistory] = await Promise.all([
    Inventory.findOne({ productId: product._id }),
    PriceConfig.findOne({ productId: product._id }),
    PriceHistory.findOne({ productId: product._id }).sort({ createdAt: -1 }),
  ]);
  return attachMarketMetadata(product, inventory, config, latestHistory);
};

/**
 * Create a new beverage product (Shop Owner / Admin).
 */
export const createProduct = async (payload) => {
  const existing = await Product.findOne({
    name: new RegExp(`^${escapeRegex(payload.name)}$`, 'i'),
  });
  if (existing) {
    throw new ApiError(409, `Product "${payload.name}" already exists.`);
  }

  const currentPrice = payload.currentPrice ?? payload.minPrice;
  const normalizedSku = payload.sku?.trim() ? payload.sku.trim().toUpperCase() : undefined;

  if (normalizedSku) {
    const duplicateSku = await Product.findOne({ sku: normalizedSku });
    if (duplicateSku) {
      throw new ApiError(409, `SKU "${normalizedSku}" is already assigned to "${duplicateSku.name}".`);
    }
  }

  const product = await Product.create({
    ...payload,
    sku: normalizedSku,
    currentPrice,
  });

  const [inventory, config] = await Promise.all([
    ensureInventoryForProduct(product._id),
    ensurePriceConfigForProduct(product),
  ]);
  return attachMarketMetadata(product, inventory, config, null);
};

/**
 * Update product details, pricing boundaries, or active status.
 */
export const updateProduct = async (productId, payload) => {
  ensureValidObjectId(productId);

  const product = await Product.findById(productId);
  if (!product) {
    throw new ApiError(404, 'Product not found.');
  }

  if (payload.name && payload.name.toLowerCase() !== product.name.toLowerCase()) {
    const duplicate = await Product.findOne({
      _id: { $ne: productId },
      name: new RegExp(`^${escapeRegex(payload.name)}$`, 'i'),
    });
    if (duplicate) {
      throw new ApiError(409, `Product "${payload.name}" already exists.`);
    }
  }

  const nextMin = payload.minPrice ?? product.minPrice;
  const nextMax = payload.maxPrice ?? product.maxPrice;
  const nextCurrent = payload.currentPrice ?? product.currentPrice;

  if (nextMax < nextMin) {
    throw new ApiError(400, 'Maximum price must be greater than or equal to minimum price.');
  }
  if (nextCurrent < nextMin || nextCurrent > nextMax) {
    throw new ApiError(
      400,
      `Current price (₹${nextCurrent}) must stay between ₹${nextMin} and ₹${nextMax}.`
    );
  }

  const updateData = { ...payload };
  if (payload.sku !== undefined) {
    const normalizedSku = payload.sku.trim() ? payload.sku.trim().toUpperCase() : undefined;
    if (normalizedSku) {
      const duplicateSku = await Product.findOne({
        _id: { $ne: productId },
        sku: normalizedSku,
      });
      if (duplicateSku) {
        throw new ApiError(
          409,
          `SKU "${normalizedSku}" is already assigned to "${duplicateSku.name}".`
        );
      }
    }
    updateData.sku = normalizedSku;
  }

  Object.assign(product, updateData);
  await product.save();

  if (payload.minPrice !== undefined || payload.maxPrice !== undefined) {
    await PriceConfig.findOneAndUpdate(
      { productId: product._id },
      { $set: { minPrice: product.minPrice, maxPrice: product.maxPrice } }
    );
  }

  return product;
};

/**
 * Deactivate a product (soft delete) to preserve historical orders and price history.
 */
export const deactivateProduct = async (productId) => {
  ensureValidObjectId(productId);

  const product = await Product.findById(productId);
  if (!product) {
    throw new ApiError(404, 'Product not found.');
  }

  product.status = 'inactive';
  await product.save();
  return product;
};
