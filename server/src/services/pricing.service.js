import mongoose from 'mongoose';
import '../models/User.js';
import { withDbRetry } from '../config/db.js';
import DemandEvent from '../models/DemandEvent.js';
import Inventory from '../models/Inventory.js';
import PriceConfig from '../models/PriceConfig.js';
import PriceHistory from '../models/PriceHistory.js';
import Product, { isPlanetSodaCategory } from '../models/Product.js';
import { ApiError } from '../utils/ApiError.js';
import { evaluateProductDemand } from './demand.service.js';
import { ensureInventoryForProduct } from './inventory.service.js';
import {
  getShopSettings,
  normalizeSirenAlertDurationSec,
  normalizeSyncIntervalSec,
} from './shopSetting.service.js';
import { emitPriceBreakTriggered, emitPriceUpdated } from '../sockets/socket.js';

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
    product.minPrice,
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
        autoBreakOnMax: true,
        manualPriceBreak: true,
        priceBreakTarget: defaultBreakTarget,
        cooldownMinutes: 5,
        continuousPurchaseEnabled: false,
        continuousPurchaseAmount: null,
        continuousPurchaseOrderCount: 2,
        continuousPurchaseWindowMinutes: 10,
        ordersSinceLastStep: 0,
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
  consumedOrders = null,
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
    config.ordersSinceLastStep = 0;
  } else if (changeType === 'MANUAL_PRICE_BREAK' || changeType === 'CONFIG_RESET') {
    config.ordersSinceLastStep = 0;
  } else if (Number.isFinite(consumedOrders) && consumedOrders > 0) {
    config.ordersSinceLastStep = Math.max(0, (config.ordersSinceLastStep ?? 0) - consumedOrders);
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

  const delta = roundCurrency(boundedPrice - previousPrice);
  const pricePayload = {
    productId: product._id.toString(),
    name: product.name,
    previousPrice,
    newPrice: boundedPrice,
    delta,
    direction: delta > 0 ? 'up' : delta < 0 ? 'down' : 'neutral',
    changeType,
    demandState,
    reason,
    createdAt: historyEntry.createdAt,
  };

  emitPriceUpdated(pricePayload);
  if (changeType === 'MANUAL_PRICE_BREAK' || changeType === 'AUTO_PRICE_BREAK') {
    emitPriceBreakTriggered(pricePayload);
  }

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
  const initialConfig = await ensurePriceConfigForProduct(productDoc);

  if (productDoc.pricingMode === 'fixed_pos' || !isPlanetSodaCategory(productDoc.category)) {
    return {
      changed: false,
      fixedPricing: true,
      message: `Fixed POS price active for ${productDoc.name}; dynamic ₹25–₹35 pricing applies only to planet Sodas.`,
      product: productDoc,
      config: initialConfig,
      demandEvent: null,
      historyEntry: null,
    };
  }

  const { demandEvent, config: evaluatedConfig, product, inventory, continuousMeta } =
    await evaluateProductDemand(productId, {
      simulatedPurchases,
      simulatedBottles,
      evaluatedBy,
    });

  let config = evaluatedConfig;
  const activeAutoRule = Number(config.salesThreshold || 10) < 90000;

  // Each confirmed customer order (any bottle count, same or different user) counts as +1 order
  if (evaluatedBy === 'ORDER_EVENT' && activeAutoRule) {
    config = await PriceConfig.findOneAndUpdate(
      { productId },
      { $inc: { ordersSinceLastStep: 1 } },
      { new: true }
    );
  }

  const threshold = Math.max(1, Number(config.salesThreshold || 10));
  const pendingOrders =
    simulatedPurchases !== undefined
      ? simulatedPurchases
      : Number(config.ordersSinceLastStep ?? 0);
  const stepsDue = activeAutoRule ? Math.floor(pendingOrders / threshold) : 0;
  const thresholdReached = stepsDue >= 1;
  const allowOrderStep = evaluatedBy === 'ORDER_EVENT' && thresholdReached;

  const cooldown = getCooldownStatus(config);
  if (!ignoreCooldown && !allowOrderStep && cooldown.active) {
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
  let consumedOrders = 0;

  const breakTarget = clampPrice(config.priceBreakTarget, product.minPrice, product.maxPrice);
  const breakOnMax = config.autoBreakOnMax !== false;

  if (thresholdReached) {
    const stepAmount = roundCurrency(config.increaseAmount * stepsDue);
    const rawTarget = roundCurrency(currentPrice + stepAmount);
    consumedOrders = stepsDue * threshold;

    // If the price surge crosses maxPrice (e.g. > ₹35), automatically break back to minPrice (₹25)
    if (breakOnMax && rawTarget > product.maxPrice) {
      targetPrice = product.minPrice;
      changeType = 'AUTO_PRICE_BREAK';
      reason = `Maximum ₹${product.maxPrice} exceeded (₹${currentPrice} + ₹${stepAmount} = ₹${rawTarget} after ${pendingOrders} order(s)) — auto price break to ₹${product.minPrice}`;
    } else if (currentPrice < product.maxPrice) {
      targetPrice = Math.min(product.maxPrice, rawTarget);
      changeType = 'AUTO_INCREASE';
      const actualDelta = roundCurrency(targetPrice - currentPrice);
      reason = `${pendingOrders} customer order(s) reached (step every ${threshold} order(s)) — increased by +₹${actualDelta}`;
    } else if (consumedOrders > 0) {
      config.ordersSinceLastStep = Math.max(0, (config.ordersSinceLastStep ?? 0) - consumedOrders);
      await config.save();
    }
  } else if (
    config.autoPriceBreak &&
    currentPrice > breakTarget &&
    demandEvent.demandState !== 'HIGH' &&
    inventory.availableStock > config.lowStockThreshold
  ) {
    targetPrice = breakTarget;
    changeType = 'AUTO_PRICE_BREAK';
    reason = `Automatic price break triggered (${demandEvent.demandState} demand, ${inventory.availableStock} bottles available)`;
  } else if (
    evaluatedBy !== 'ORDER_EVENT' &&
    activeAutoRule &&
    demandEvent.demandState === 'LOW' &&
    currentPrice > product.minPrice &&
    inventory.availableStock > config.lowStockThreshold
  ) {
    targetPrice = Math.max(product.minPrice, roundCurrency(currentPrice - config.decreaseAmount));
    changeType = 'AUTO_DECREASE';
    reason = `Low order count (${demandEvent.purchaseCount} orders) with abundant stock (${inventory.availableStock} bottles available)`;
  }

  if (!changeType || targetPrice === currentPrice) {
    return {
      changed: false,
      cooldownActive: false,
      cooldown: getCooldownStatus(config),
      message: `Orders tracked (${pendingOrders}/${threshold}); price remained at ₹${currentPrice}.`,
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
    consumedOrders,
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

  const thresholdChanged =
    payload.salesThreshold !== undefined && payload.salesThreshold !== config.salesThreshold;
  Object.assign(config, payload);
  if (thresholdChanged) {
    config.ordersSinceLastStep = 0;
  }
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
    .sort({ createdAt: -1 })
    .limit(safeLimit)
    .lean();

  return {
    product,
    history: [...history].reverse(),
  };
};

/**
 * Build a unified combined multi-beverage time series + individual snapshots
 * for both the Customer overall chart and the Public TV Market Board.
 */
export const getCombinedMarketOverview = async (limit = 40) => {
  const safeLimit = Math.min(100, Math.max(5, Number(limit) || 40));
  const [activeProducts, shopSettings] = await Promise.all([
    withDbRetry(() => Product.find({ status: 'active' }).sort({ createdAt: 1 }).lean()),
    getShopSettings().catch(() => null),
  ]);
  const syncIntervalSec = normalizeSyncIntervalSec(shopSettings?.tvSyncIntervalSec);
  const sirenAlertDurationSec = normalizeSirenAlertDurationSec(
    shopSettings?.sirenAlertDurationSec
  );

  if (activeProducts.length === 0) {
    return {
      products: [],
      combinedSeries: [],
      recentMovements: [],
      syncIntervalSec,
      sirenAlertDurationSec,
      generatedAt: new Date().toISOString(),
    };
  }

  const productIds = activeProducts.map((p) => p._id);
  const historyFetchLimit = Math.max(safeLimit * 4, 160);

  const [existingConfigs, inventories, recentHistoriesDesc] = await withDbRetry(() =>
    Promise.all([
      PriceConfig.find({ productId: { $in: productIds } }).lean(),
      Inventory.find({ productId: { $in: productIds } }).lean(),
      PriceHistory.find({ productId: { $in: productIds } })
        .sort({ createdAt: -1 })
        .limit(historyFetchLimit)
        .lean(),
    ])
  );

  const existingConfigIds = new Set(existingConfigs.map((c) => c.productId.toString()));
  const missingConfigProducts = activeProducts.filter(
    (p) => !existingConfigIds.has(p._id.toString())
  );
  const createdConfigs = missingConfigProducts.length
    ? await Promise.all(missingConfigProducts.map((p) => ensurePriceConfigForProduct(p)))
    : [];

  const configs = [...existingConfigs, ...createdConfigs];
  const allHistories = recentHistoriesDesc.reverse();

  const cfgMap = new Map(configs.map((c) => [c.productId.toString(), c]));
  const invMap = new Map(inventories.map((i) => [i.productId.toString(), i]));
  const histByProduct = new Map();

  for (const entry of allHistories) {
    const key = entry.productId.toString();
    if (!histByProduct.has(key)) {
      histByProduct.set(key, []);
    }
    histByProduct.get(key).push(entry);
  }

  // Carry-forward latest known price per product across chronological events
  const runningPrices = {};
  for (const p of activeProducts) {
    const list = histByProduct.get(p._id.toString()) || [];
    runningPrices[p.name] = list[0]?.previousPrice ?? p.currentPrice;
  }

  const trimmedTimeline = allHistories.slice(-safeLimit);
  const productNameById = new Map(activeProducts.map((p) => [p._id.toString(), p.name]));

  // Seed initial baseline before trimmed window if needed
  for (const p of activeProducts) {
    const list = histByProduct.get(p._id.toString()) || [];
    const firstIncludedIdx = list.findIndex((item) =>
      trimmedTimeline.some((t) => t._id.toString() === item._id.toString())
    );
    if (firstIncludedIdx > 0) {
      runningPrices[p.name] = list[firstIncludedIdx - 1].newPrice;
    }
  }

  const combinedSeries = trimmedTimeline.map((entry) => {
    const pName = productNameById.get(entry.productId.toString());
    if (pName) {
      runningPrices[pName] = entry.newPrice;
    }

    const dt = new Date(entry.createdAt);
    return {
      timestamp: entry.createdAt,
      time: dt.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
      fullTime: dt.toLocaleString('en-IN'),
      ...runningPrices,
    };
  });

  // Ensure the final point always reflects exact live currentPrice of every active product
  if (combinedSeries.length > 0) {
    const now = new Date();
    const livePoint = {
      timestamp: now.toISOString(),
      time: 'Live',
      fullTime: now.toLocaleString('en-IN'),
    };
    for (const p of activeProducts) {
      livePoint[p.name] = p.currentPrice;
    }
    combinedSeries.push(livePoint);
  }

  const products = activeProducts.map((p) => {
    const idStr = p._id.toString();
    const cfg = cfgMap.get(idStr);
    const inv = invMap.get(idStr);
    const hist = (histByProduct.get(idStr) || []).slice(-25);
    const latest = hist[hist.length - 1] || null;
    const delta = latest ? roundCurrency(latest.newPrice - latest.previousPrice) : 0;
    const availableStock = inv?.availableStock ?? 0;
    const lowStockThreshold = inv?.lowStockThreshold ?? 10;
    const isLowStock = availableStock <= lowStockThreshold;
    const piecesSold = (inv?.soldStock ?? 0) + (inv?.reservedStock ?? 0);
    const demandState = isLowStock ? 'HIGH' : cfg?.currentDemandState || 'NORMAL';

    return {
      _id: p._id,
      name: p.name,
      category: p.category,
      image: p.image,
      currentPrice: p.currentPrice,
      minPrice: p.minPrice,
      maxPrice: p.maxPrice,
      demandState,
      delta,
      direction: delta > 0 ? 'up' : delta < 0 ? 'down' : 'neutral',
      availableStock,
      piecesSold,
      isLowStock,
      history: hist,
    };
  });

  const recentMovements = [...allHistories]
    .reverse()
    .filter((entry) => entry.changeType !== 'INITIAL')
    .slice(0, 12)
    .map((entry) => ({
      _id: entry._id,
      productId: entry.productId,
      productName: productNameById.get(entry.productId.toString()) || 'Beverage',
      previousPrice: entry.previousPrice,
      newPrice: entry.newPrice,
      delta: roundCurrency(entry.newPrice - entry.previousPrice),
      changeType: entry.changeType,
      reason: entry.reason,
      createdAt: entry.createdAt,
    }));

  return {
    products,
    combinedSeries,
    recentMovements,
    syncIntervalSec,
    sirenAlertDurationSec,
    generatedAt: new Date().toISOString(),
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
