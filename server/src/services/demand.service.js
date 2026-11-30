import mongoose from 'mongoose';
import DemandEvent from '../models/DemandEvent.js';
import Inventory from '../models/Inventory.js';
import PriceConfig from '../models/PriceConfig.js';
import Product from '../models/Product.js';
import { ApiError } from '../utils/ApiError.js';
import { ensureInventoryForProduct } from './inventory.service.js';
import { emitDemandUpdated } from '../sockets/socket.js';

/**
 * Pure demand classification based on sales volume, continuous orders, and available inventory.
 * Low stock denotes a high number of pieces sold, so scarce inventory always signals HIGH demand.
 */
export const classifyDemandState = ({
  bottlesSold,
  availableInventory,
  salesThreshold,
  lowDemandThreshold,
  lowStockThreshold,
  continuousBuying = false,
}) => {
  const highVolume = bottlesSold >= salesThreshold;
  const scarceInventory = availableInventory <= lowStockThreshold;

  if (highVolume || scarceInventory || continuousBuying) {
    return 'HIGH';
  }

  if (bottlesSold <= lowDemandThreshold && availableInventory > lowStockThreshold * 2) {
    return 'LOW';
  }

  return 'NORMAL';
};

/**
 * Count recent non-cancelled orders containing this product within the continuous purchase window.
 */
export const getContinuousOrderCount = async (productId, windowMinutes = 10) => {
  const OrderModel = mongoose.models.Order;
  if (!OrderModel) {
    return 0;
  }

  const windowStart = new Date(Date.now() - Math.max(1, windowMinutes) * 60 * 1000);
  return OrderModel.countDocuments({
    createdAt: { $gte: windowStart },
    orderStatus: { $in: ['confirmed', 'ready_for_collection', 'completed'] },
    'items.productId': productId,
  });
};

/**
 * Aggregate successful sales within the configured evaluation window.
 * Uses Orders once available (Phase 6), and falls back to Inventory movement records.
 */
export const getSalesMetricsInWindow = async (productId, evaluationWindowMinutes) => {
  const windowStart = new Date(Date.now() - evaluationWindowMinutes * 60 * 1000);
  const OrderModel = mongoose.models.Order;

  if (OrderModel) {
    const orders = await OrderModel.find({
      createdAt: { $gte: windowStart },
      orderStatus: { $in: ['confirmed', 'ready_for_collection', 'completed'] },
      'items.productId': productId,
    }).lean();

    let bottlesSold = 0;
    for (const order of orders) {
      for (const item of order.items || []) {
        if (String(item.productId) === String(productId)) {
          bottlesSold += item.quantity;
        }
      }
    }

    return {
      purchaseCount: orders.length,
      bottlesSold,
    };
  }

  const inventory = await Inventory.findOne({ productId }).lean();
  if (!inventory) {
    return { purchaseCount: 0, bottlesSold: 0 };
  }

  const recentSales = (inventory.history || []).filter(
    (entry) =>
      entry.type === 'FULFILLED' &&
      entry.createdAt &&
      new Date(entry.createdAt) >= windowStart
  );

  return {
    purchaseCount: recentSales.length,
    bottlesSold: recentSales.reduce((sum, entry) => sum + Math.abs(entry.quantityChange || 0), 0),
  };
};

/**
 * Evaluate and persist a DemandEvent snapshot for a product.
 */
export const evaluateProductDemand = async (
  productId,
  {
    simulatedPurchases,
    simulatedBottles,
    evaluatedBy = 'SYSTEM_CRON',
  } = {}
) => {
  const product = await Product.findById(productId);
  if (!product) {
    throw new ApiError(404, 'Product not found.');
  }

  let config = await PriceConfig.findOne({ productId });
  if (!config) {
    config = await PriceConfig.create({
      productId,
      initialPrice: product.currentPrice,
      minPrice: product.minPrice,
      maxPrice: product.maxPrice,
      priceBreakTarget: Math.min(
        product.maxPrice,
        Math.max(product.minPrice, Math.round((product.minPrice + product.maxPrice) / 2))
      ),
    });
  }

  const inventory = await ensureInventoryForProduct(productId);
  const windowMinutes = config.evaluationWindowMinutes;

  const actualMetrics = await getSalesMetricsInWindow(productId, windowMinutes);
  const bottlesSold =
    simulatedBottles !== undefined ? simulatedBottles : actualMetrics.bottlesSold;
  const purchaseCount =
    simulatedPurchases !== undefined
      ? simulatedPurchases
      : simulatedBottles !== undefined
        ? Math.max(1, Math.ceil(simulatedBottles / 2))
        : actualMetrics.purchaseCount;

  const previousDemandState = config.currentDemandState || 'NORMAL';
  const availableInventory = inventory.availableStock;
  const piecesSold = (inventory.soldStock ?? 0) + (inventory.reservedStock ?? 0);
  const salesVelocity = Number((bottlesSold / Math.max(windowMinutes, 1)).toFixed(3));

  const continuousEnabled = config.continuousPurchaseEnabled ?? true;
  const continuousThreshold = config.continuousPurchaseOrderCount ?? 2;
  const continuousWindowMinutes = config.continuousPurchaseWindowMinutes ?? 10;
  const recentOrderCount =
    evaluatedBy === 'ORDER_EVENT' && continuousEnabled
      ? await getContinuousOrderCount(productId, continuousWindowMinutes)
      : 0;
  const isContinuousPurchasing =
    evaluatedBy === 'ORDER_EVENT' &&
    continuousEnabled &&
    recentOrderCount >= continuousThreshold;

  const demandState = classifyDemandState({
    bottlesSold,
    availableInventory,
    salesThreshold: config.salesThreshold,
    lowDemandThreshold: config.lowDemandThreshold,
    lowStockThreshold: config.lowStockThreshold,
    continuousBuying: isContinuousPurchasing,
  });

  const demandEvent = await DemandEvent.create({
    productId,
    demandState,
    previousDemandState,
    purchaseCount,
    bottlesSold,
    availableInventory,
    salesVelocity,
    currentPrice: product.currentPrice,
    evaluationWindowMinutes: windowMinutes,
    evaluatedBy,
  });

  config.currentDemandState = demandState;
  config.lastEvaluatedAt = new Date();
  await config.save();

  emitDemandUpdated({
    productId: product._id.toString(),
    name: product.name,
    demandState,
    previousDemandState,
    purchaseCount,
    bottlesSold,
    piecesSold,
    availableInventory,
    salesVelocity,
    evaluatedAt: config.lastEvaluatedAt,
  });

  return {
    demandEvent,
    config,
    product,
    inventory,
    continuousMeta: {
      enabled: continuousEnabled,
      recentOrderCount,
      continuousThreshold,
      continuousWindowMinutes,
      isContinuousPurchasing,
      piecesSold,
    },
  };
};
