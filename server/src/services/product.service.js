import mongoose from 'mongoose';
import Product, {
  isPlanetSodaCategory,
  resolveParentCategory,
} from '../models/Product.js';
import Ingredient from '../models/Ingredient.js';
import Inventory from '../models/Inventory.js';
import PriceConfig from '../models/PriceConfig.js';
import PriceHistory from '../models/PriceHistory.js';
import ProductRecipe from '../models/ProductRecipe.js';
import { ensureInventoryForProduct } from './inventory.service.js';
import { computeRecipeAvailability } from './localInventory.service.js';
import { ensurePriceConfigForProduct } from './pricing.service.js';
import { ApiError } from '../utils/ApiError.js';

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const ensureValidObjectId = (id) => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(400, 'Invalid product ID format.');
  }
};

const isDateExpired = (expiryDate) => {
  if (!expiryDate) return false;
  const d = new Date(expiryDate);
  if (Number.isNaN(d.getTime())) return false;
  const endOfDay = new Date(d);
  endOfDay.setUTCHours(23, 59, 59, 999);
  return Date.now() > endOfDay.getTime();
};

const attachMarketMetadata = (
  productDoc,
  inventoryDoc,
  configDoc,
  latestHistoryDoc,
  recipeAvailability = null
) => {
  const productObj = productDoc.toJSON ? productDoc.toJSON() : { ...productDoc };
  const expiryDate = inventoryDoc?.expiryDate || null;
  const isExpired = isDateExpired(expiryDate);
  const rawAvailable = inventoryDoc?.availableStock ?? 0;
  const availableStock = isExpired ? 0 : rawAvailable;
  const lowStockThreshold = inventoryDoc?.lowStockThreshold ?? 10;
  const piecesSold = (inventoryDoc?.soldStock ?? 0) + (inventoryDoc?.reservedStock ?? 0);
  const isLowStock = !isExpired && availableStock > 0 && availableStock <= lowStockThreshold;
  const demandState = availableStock <= lowStockThreshold ? 'HIGH' : configDoc?.currentDemandState || 'NORMAL';

  const hasRecipe = Boolean(recipeAvailability?.hasRecipe);
  const recipeOutOfStock = hasRecipe
    ? Boolean(
        recipeAvailability.hasExpiredIngredient ||
          recipeAvailability.ingredientStockStatus === 'out_of_stock' ||
          Number(recipeAvailability.maxMakeableUnits ?? 0) <= 0
      )
    : false;
  const computedOutOfStock = hasRecipe ? recipeOutOfStock : isExpired || availableStock === 0;

  const delta = latestHistoryDoc
    ? Math.round((latestHistoryDoc.newPrice - latestHistoryDoc.previousPrice) * 100) / 100
    : 0;

  return {
    ...productObj,
    stock: {
      availableStock,
      rawAvailableStock: rawAvailable,
      lowStockThreshold,
      piecesSold,
      expiryDate,
      isExpired,
      hasRecipe,
      maxMakeableUnits: hasRecipe ? recipeAvailability.maxMakeableUnits : null,
      ingredientStockStatus: hasRecipe ? recipeAvailability.ingredientStockStatus : 'no_recipe',
      hasExpiredIngredient: Boolean(recipeAvailability?.hasExpiredIngredient),
      inStock: !computedOutOfStock,
      isLowStock,
      isOutOfStock: computedOutOfStock,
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

  const [inventories, configs, latestHistories, recipes, ingredients] = await Promise.all([
    Inventory.find({ productId: { $in: productIds } }),
    PriceConfig.find({ productId: { $in: productIds } }),
    PriceHistory.aggregate([
      { $match: { productId: { $in: productIds } } },
      { $sort: { createdAt: -1 } },
      { $group: { _id: '$productId', doc: { $first: '$$ROOT' } } },
    ]),
    ProductRecipe.find({ productId: { $in: productIds } }).lean(),
    Ingredient.find({}).lean(),
  ]);

  const invMap = new Map(inventories.map((inv) => [inv.productId.toString(), inv]));
  const cfgMap = new Map(configs.map((cfg) => [cfg.productId.toString(), cfg]));
  const histMap = new Map(latestHistories.map((h) => [h._id.toString(), h.doc]));
  const recipeMap = new Map(recipes.map((r) => [r.productId.toString(), r]));
  const ingredientMap = new Map(ingredients.map((i) => [i._id.toString(), i]));

  return products.map((product) => {
    const idStr = product._id.toString();
    const recipe = recipeMap.get(idStr);
    const recipeAvailability = recipe ? computeRecipeAvailability(recipe, ingredientMap) : null;
    return attachMarketMetadata(
      product,
      invMap.get(idStr),
      cfgMap.get(idStr),
      histMap.get(idStr),
      recipeAvailability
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

  const {
    initialStock,
    lowStockThreshold,
    ...productFields
  } = payload;

  const isSoda = isPlanetSodaCategory(productFields.category);
  const currentPrice = productFields.currentPrice ?? productFields.minPrice ?? 25;
  const minPrice = isSoda ? (productFields.minPrice ?? 25) : currentPrice;
  const maxPrice = isSoda ? (productFields.maxPrice ?? 35) : currentPrice;
  const pricingMode = productFields.pricingMode || (isSoda ? 'dynamic_soda' : 'fixed_pos');
  const inventoryMode = productFields.inventoryMode || (isSoda ? 'soda_tank' : 'retail_unit');
  const parentCategory =
    productFields.parentCategory !== undefined
      ? productFields.parentCategory
      : resolveParentCategory(productFields.category);

  const normalizedSku = productFields.sku?.trim()
    ? productFields.sku.trim().toUpperCase()
    : undefined;

  if (normalizedSku) {
    const duplicateSku = await Product.findOne({ sku: normalizedSku });
    if (duplicateSku) {
      throw new ApiError(409, `SKU "${normalizedSku}" is already assigned to "${duplicateSku.name}".`);
    }
  }

  const product = await Product.create({
    ...productFields,
    parentCategory,
    pricingMode,
    inventoryMode,
    sku: normalizedSku,
    minPrice,
    maxPrice,
    currentPrice,
  });

  const [inventory, config] = await Promise.all([
    ensureInventoryForProduct(product._id),
    ensurePriceConfigForProduct(product),
  ]);

  if (initialStock !== undefined || lowStockThreshold !== undefined) {
    const initQty = Math.max(0, Math.round(Number(initialStock ?? inventory.availableStock)));
    const lowQty = Math.max(0, Math.round(Number(lowStockThreshold ?? inventory.lowStockThreshold)));
    inventory.availableStock = initQty;
    inventory.totalStock = initQty;
    inventory.lowStockThreshold = lowQty;
    if (initQty > 0) {
      inventory.history.push({
        type: 'INITIAL_STOCK',
        quantityChange: initQty,
        previousAvailable: 0,
        newAvailable: initQty,
        reason: isSoda ? 'Starting soda stock' : 'Opening POS stock',
      });
    }
    await inventory.save();
  }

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

  const nextCategory = payload.category ?? product.category;
  const isSoda = isPlanetSodaCategory(nextCategory);
  const nextCurrent = payload.currentPrice ?? product.currentPrice;
  const nextMin =
    payload.minPrice !== undefined
      ? payload.minPrice
      : isSoda
        ? product.minPrice
        : nextCurrent;
  const nextMax =
    payload.maxPrice !== undefined
      ? payload.maxPrice
      : isSoda
        ? product.maxPrice
        : nextCurrent;

  if (nextMax < nextMin) {
    throw new ApiError(400, 'Maximum price must be greater than or equal to minimum price.');
  }
  if (nextCurrent < nextMin || nextCurrent > nextMax) {
    throw new ApiError(
      400,
      `Current price (₹${nextCurrent}) must stay between ₹${nextMin} and ₹${nextMax}.`
    );
  }

  const updateData = {
    ...payload,
    minPrice: nextMin,
    maxPrice: nextMax,
    currentPrice: nextCurrent,
    pricingMode: payload.pricingMode || (isSoda ? 'dynamic_soda' : 'fixed_pos'),
    inventoryMode: payload.inventoryMode || (isSoda ? 'soda_tank' : 'retail_unit'),
    ...(payload.category !== undefined && payload.parentCategory === undefined
      ? { parentCategory: resolveParentCategory(nextCategory) }
      : {}),
  };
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

/**
 * Permanently delete a product and its associated inventory, pricing, and recipe records.
 */
export const permanentlyDeleteProduct = async (productId) => {
  ensureValidObjectId(productId);

  const product = await Product.findByIdAndDelete(productId);
  if (!product) {
    throw new ApiError(404, 'Product not found.');
  }

  await Promise.all([
    Inventory.deleteMany({ productId }),
    PriceConfig.deleteMany({ productId }),
    PriceHistory.deleteMany({ productId }),
    ProductRecipe.deleteMany({ productId }),
  ]);

  return product;
};
