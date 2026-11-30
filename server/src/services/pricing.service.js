import mongoose from 'mongoose';
import '../models/User.js';
import DemandEvent from '../models/DemandEvent.js';
import Inventory from '../models/Inventory.js';
import PriceConfig from '../models/PriceConfig.js';
import PriceHistory from '../models/PriceHistory.js';
import Product from '../models/Product.js';
import { ApiError } from '../utils/ApiError.js';
import { evaluateProductDemand } from './demand.service.js';
import { ensureInventoryForProduct } from './inventory.service.js';

const ensureValidObjectId = (id) => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(400, 'Invalid product ID format.');
  }
};

const roundCurrency = (value) => Math.round(value * 100) / 100;

const clampPrice = (value, minPrice, maxPrice) =>
  Math.min(maxPrice, Math.max(minPrice, roundCurrency(value)));

/**
 * Compute remaining cooldown duration for automatic price adjustments.
 */
export const getCooldownStatus = (config, now = new Date()) => {
  if (!config?.lastPriceChangeAt || !config.cooldownMinutes) {
    return {
      active: false,
      remainingSeconds: 0,
      nextEligibleAt: null,
    };
  }

  const cooldownMs = config.cooldownMinutes * 60 * 1000;
  const elapsedMs = now.getTime() - new Date(config.lastPriceChangeAt).getTime();
  if (elapsedMs >= cooldownMs) {
    return {
      active: false,
      remainingSeconds: 0,
      nextEligibleAt: null,
    };
  }

  const remainingMs = cooldownMs - elapsedMs;
  return {
    active: true,
    remainingSeconds: Math.ceil(remainingMs / 1000),
    nextEligibleAt: new Date(new Date(config.lastPriceChangeAt).getTime() + cooldownMs),
  };
};

/**
 * Ensure a PriceConfig and initial PriceHistory baseline exist for a product.
 */
export const ensurePriceConfigForProduct = async (product) => {
  const defaultBreakTarget = clampPrice(
    Math.round((product.minPrice + product.maxPrice) / 2),
    product.minPrice,
    product.maxPrice
  );

  const config = await PriceConfig.findOneAndUpdate(
    { productId: product._id },
    {
      $setOnInsert: {
        productId: product._id,
        initialPrice: product.currentPrice,
        minPrice: product.minPrice,
        maxPrice: product.maxPrice,
        increaseAmount: 2,
        decreaseAmount: 1,
        evaluationWindowMinutes: 15,
        salesThreshold: 10,
        lowDemandThreshold: 2,
        lowStockThreshold: 10,
        autoPriceBreak: false,
        manualPriceBreak: true,
        priceBreakTarget: defaultBreakTarget,
        cooldownMinutes: 5,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  const historyCount = await PriceHistory.countDocuments({ productId: product._id });
  if (historyCount === 0) {
    await PriceHistory.create({
      productId: product._id,
      previousPrice: product.currentPrice,
      newPrice: product.currentPrice,
      reason: 'Initial base market price listing',
      changeType: 'INITIAL',
      demandState: config.currentDemandState || 'NORMAL',
    });
  }

  return config;
};

/**
 * Record an updated price onto Product, PriceConfig, and PriceHistory.
 */
const applyPriceChange = async ({
  product,
  config,
  newPrice,
  changeType,
  reason,
  demandState = 'NORMAL',
  triggeredBy = null,
}) => {
  const previousPrice = product.currentPrice;
  const boundedPrice = clampPrice(newPrice, product.minPrice, product.maxPrice);

  if (boundedPrice === previousPrice) {
    return { changed: false, product, config, historyEntry: null };
  }

  product.currentPrice = boundedPrice;
  await product.save();

  const now = new Date();
  config.lastPriceChangeAt = now;
  if (changeType === 'AUTO_PRICE_BREAK') {
    config.lastAutoBreakAt = now;
  }
  await config.save();

  const historyEntry = await PriceHistory.create({
    productId: product._id,
    previousPrice,
    newPrice: boundedPrice,
    reason,
    changeType,
    demandState,
    triggeredBy,
  });

  return { changed: true, product, config, historyEntry };
};

/**
 * Evaluate demand and automatically adjust price (or trigger automatic price break).
 */
export const evaluateAndAdjustPrice = async (
  productId,
  {
    simulatedPurchases,
    simulatedBottles,
    ignoreCooldown = false,
    evaluatedBy = 'SYSTEM_CRON',
    userId = null,
  } = {}
) => {
  ensureValidObjectId(productId);

  const productDoc = await Product.findById(productId);
  if (!productDoc) {
    throw new ApiError(404, 'Product not found.');
  }
  await ensurePriceConfigForProduct(productDoc);

  const { demandEvent, config, product, inventory } = await evaluateProductDemand(productId, {
    simulatedPurchases,
    simulatedBottles,
    evaluatedBy,
  });

  const cooldown = getCooldownStatus(config);
  if (!ignoreCooldown && cooldown.active) {
    return {
      changed: false,
      cooldownActive: true,
      cooldown,
      message: `Cooldown active (${cooldown.remainingSeconds}s remaining); automatic price change skipped.`,
      product,
      config,
      demandEvent,
      historyEntry: null,
    };
  }

  const currentPrice = product.currentPrice;
  let targetPrice = currentPrice;
  let changeType = null;
  let reason = '';

  // 1. Automatic price break when enabled and price is elevated above target while demand cools
  const breakTarget = clampPrice(config.priceBreakTarget, product.minPrice, product.maxPrice);
  const eligibleForAutoBreak =
    config.autoPriceBreak &&
    currentPrice > breakTarget &&
    demandEvent.demandState !== 'HIGH' &&
    inventory.availableStock > config.lowStockThreshold;

  if (eligibleForAutoBreak) {
    targetPrice = breakTarget;
    changeType = 'AUTO_PRICE_BREAK';
    reason = `Automatic price break triggered (${demandEvent.demandState} demand, ${inventory.availableStock} bottles available)`;
  } else if (demandEvent.demandState === 'HIGH' && currentPrice < product.maxPrice) {
    targetPrice = Math.min(product.maxPrice, roundCurrency(currentPrice + config.increaseAmount));
    changeType = 'AUTO_INCREASE';
    reason = `High demand (${demandEvent.bottlesSold} bottles sold in ${config.evaluationWindowMinutes}m, stock: ${inventory.availableStock})`;
  } else if (
    demandEvent.demandState === 'LOW' &&
    currentPrice > product.minPrice &&
    inventory.availableStock > config.lowStockThreshold
  ) {
    targetPrice = Math.max(product.minPrice, roundCurrency(currentPrice - config.decreaseAmount));
    changeType = 'AUTO_DECREASE';
    reason = `Low demand (${demandEvent.bottlesSold} bottles sold in ${config.evaluationWindowMinutes}m, stock: ${inventory.availableStock})`;
  }

  if (!changeType || targetPrice === currentPrice) {
    return {
      changed: false,
      cooldownActive: false,
      cooldown: getCooldownStatus(config),
      message: `Demand evaluated as ${demandEvent.demandState}; price remained at ₹${currentPrice}.`,
      product,
      config,
      demandEvent,
      historyEntry: null,
    };
  }

  const applied = await applyPriceChange({
    product,
    config,
    newPrice: targetPrice,
    changeType,
    reason,
    demandState: demandEvent.demandState,
    triggeredBy: userId,
  });

  return {
    changed: applied.changed,
    cooldownActive: false,
    cooldown: getCooldownStatus(applied.config),
    message: `Price updated from ₹${applied.historyEntry.previousPrice} to ₹${applied.historyEntry.newPrice}.`,
    product: applied.product,
    config: applied.config,
    demandEvent,
    historyEntry: applied.historyEntry,
  };
};

/**
 * Evaluate all active products (used by scheduled node-cron task).
 */
export const evaluateAllActiveProducts = async () => {
  const activeProducts = await Product.find({ status: 'active' });
  const results = [];

  for (const product of activeProducts) {
    const result = await evaluateAndAdjustPrice(product._id, {
      evaluatedBy: 'SYSTEM_CRON',
    });
    results.push(result);
  }

  return results;
};

/**
 * Manually increase or decrease a product's price within configured [minPrice, maxPrice].
 */
export const adjustPriceManually = async (
  productId,
  { direction, amount, reason = '' },
  userId
) => {
  ensureValidObjectId(productId);

  const product = await Product.findById(productId);
  if (!product) {
    throw new ApiError(404, 'Product not found.');
  }

  const config = await ensurePriceConfigForProduct(product);
  const step =
    amount ?? (direction === 'increase' ? config.increaseAmount : config.decreaseAmount);
  const rawTarget =
    direction === 'increase' ? product.currentPrice + step : product.currentPrice - step;
  const nextPrice = clampPrice(rawTarget, product.minPrice, product.maxPrice);

  if (nextPrice === product.currentPrice) {
    throw new ApiError(
      400,
      direction === 'increase'
        ? `Price is already at the maximum cap (₹${product.maxPrice}).`
        : `Price is already at the minimum floor (₹${product.minPrice}).`
    );
  }

  const changeType = direction === 'increase' ? 'MANUAL_INCREASE' : 'MANUAL_DECREASE';
  const finalReason =
    reason.trim() ||
    (direction === 'increase'
      ? `Manual price increase (+₹${roundCurrency(nextPrice - product.currentPrice)}) by owner`
      : `Manual price decrease (-₹${roundCurrency(product.currentPrice - nextPrice)}) by owner`);

  return applyPriceChange({
    product,
    config,
    newPrice: nextPrice,
    changeType,
    reason: finalReason,
    demandState: config.currentDemandState,
    triggeredBy: userId,
  });
};

/**
 * Trigger a manual price break to a specific target price within [minPrice, maxPrice].
 */
export const triggerManualPriceBreak = async (
  productId,
  { targetPrice, reason = '' },
  userId
) => {
  ensureValidObjectId(productId);

  const product = await Product.findById(productId);
  if (!product) {
    throw new ApiError(404, 'Product not found.');
  }

  const config = await ensurePriceConfigForProduct(product);
  if (!config.manualPriceBreak) {
    throw new ApiError(400, 'Manual price break is disabled in this product configuration.');
  }

  if (targetPrice < product.minPrice || targetPrice > product.maxPrice) {
    throw new ApiError(
      400,
      `Price break target (₹${targetPrice}) must stay between ₹${product.minPrice} and ₹${product.maxPrice}.`
    );
  }

  if (targetPrice === product.currentPrice) {
    throw new ApiError(400, `Product price is already ₹${targetPrice}.`);
  }

  config.priceBreakTarget = targetPrice;
  const finalReason =
    reason.trim() ||
    `Manual price break triggered by owner (₹${product.currentPrice} → ₹${targetPrice})`;

  return applyPriceChange({
    product,
    config,
    newPrice: targetPrice,
    changeType: 'MANUAL_PRICE_BREAK',
    reason: finalReason,
    demandState: config.currentDemandState,
    triggeredBy: userId,
  });
};

/**
 * Update per-product dynamic pricing rules and synchronize product price bounds.
 */
export const updatePriceConfig = async (productId, payload, userId) => {
  ensureValidObjectId(productId);

  const product = await Product.findById(productId);
  if (!product) {
    throw new ApiError(404, 'Product not found.');
  }

  const config = await ensurePriceConfigForProduct(product);

  const nextMin = payload.minPrice ?? config.minPrice;
  const nextMax = payload.maxPrice ?? config.maxPrice;
  const nextInitial = payload.initialPrice ?? config.initialPrice;
  const nextBreakTarget = payload.priceBreakTarget ?? config.priceBreakTarget;
  const nextSalesThreshold = payload.salesThreshold ?? config.salesThreshold;
  const nextLowDemandThreshold = payload.lowDemandThreshold ?? config.lowDemandThreshold;

  if (nextMax < nextMin) {
    throw new ApiError(400, 'Maximum price must be greater than or equal to minimum price.');
  }
  if (nextInitial < nextMin || nextInitial > nextMax) {
    throw new ApiError(400, `Initial price must stay between ₹${nextMin} and ₹${nextMax}.`);
  }
  if (nextBreakTarget < nextMin || nextBreakTarget > nextMax) {
    throw new ApiError(400, `Price break target must stay between ₹${nextMin} and ₹${nextMax}.`);
  }
  if (nextLowDemandThreshold >= nextSalesThreshold) {
    throw new ApiError(400, 'Low demand threshold must be less than sales threshold.');
  }

  Object.assign(config, payload);
  await config.save();

  const previousPrice = product.currentPrice;
  product.minPrice = nextMin;
  product.maxPrice = nextMax;
  const clampedCurrent = clampPrice(product.currentPrice, nextMin, nextMax);

  if (clampedCurrent !== previousPrice) {
    product.currentPrice = clampedCurrent;
    await PriceHistory.create({
      productId: product._id,
      previousPrice,
      newPrice: clampedCurrent,
      reason: `Price adjusted to fit updated bounds (₹${nextMin}–₹${nextMax})`,
      changeType: 'CONFIG_RESET',
      demandState: config.currentDemandState,
      triggeredBy: userId,
    });
  }
  await product.save();

  if (payload.lowStockThreshold !== undefined) {
    await ensureInventoryForProduct(product._id);
    await Inventory.findOneAndUpdate(
      { productId: product._id },
      { $set: { lowStockThreshold: payload.lowStockThreshold } }
    );
  }

  return { product, config };
};

/**
 * Get live price snapshot and latest movement delta for a single product.
 */
export const getProductPriceSnapshot = async (productId) => {
  ensureValidObjectId(productId);

  const product = await Product.findById(productId);
  if (!product) {
    throw new ApiError(404, 'Product not found.');
  }

  const config = await ensurePriceConfigForProduct(product);
  const recentHistory = await PriceHistory.find({ productId })
    .sort({ createdAt: -1 })
    .limit(2)
    .lean();

  const latest = recentHistory[0] || null;
  const delta = latest ? roundCurrency(latest.newPrice - latest.previousPrice) : 0;

  return {
    productId: product._id,
    name: product.name,
    currentPrice: product.currentPrice,
    minPrice: product.minPrice,
    maxPrice: product.maxPrice,
    demandState: config.currentDemandState,
    delta,
    direction: delta > 0 ? 'up' : delta < 0 ? 'down' : 'neutral',
    lastChange: latest,
  };
};

/**
 * Get live price snapshots for all active products.
 */
export const getAllActivePriceSnapshots = async () => {
  const products = await Product.find({ status: 'active' }).sort({ createdAt: 1 });
  return Promise.all(products.map((product) => getProductPriceSnapshot(product._id)));
};

/**
 * Get chronological price history for charts and audit tables.
 */
export const getProductPriceHistory = async (productId, limit = 50) => {
  ensureValidObjectId(productId);

  const product = await Product.findById(productId);
  if (!product) {
    throw new ApiError(404, 'Product not found.');
  }

  await ensurePriceConfigForProduct(product);

  const safeLimit = Math.min(200, Math.max(1, Number(limit) || 50));
  const history = await PriceHistory.find({ productId })
    .populate('triggeredBy', 'name role')
    .sort({ createdAt: -1 })
    .limit(safeLimit);

  return {
    product,
    history: [...history].reverse(),
  };
};

/**
 * Get full owner pricing overview across all products.
 */
export const getOwnerPricingOverview = async () => {
  const products = await Product.find({}).sort({ createdAt: 1 });
  const items = await Promise.all(
    products.map(async (product) => {
      const config = await ensurePriceConfigForProduct(product);
      const inventory = await ensureInventoryForProduct(product._id);
      const [latestDemand, latestHistory] = await Promise.all([
        DemandEvent.findOne({ productId: product._id }).sort({ createdAt: -1 }).lean(),
        PriceHistory.findOne({ productId: product._id }).sort({ createdAt: -1 }).lean(),
      ]);

      return {
        product,
        config,
        inventory: {
          availableStock: inventory.availableStock,
          reservedStock: inventory.reservedStock,
          soldStock: inventory.soldStock,
          lowStockThreshold: inventory.lowStockThreshold,
        },
        cooldown: getCooldownStatus(config),
        latestDemand,
        latestHistory,
      };
    })
  );

  return items;
};
