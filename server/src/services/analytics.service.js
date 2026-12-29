import DemandEvent from '../models/DemandEvent.js';
import HeatmapOrderSnapshot from '../models/HeatmapOrderSnapshot.js';
import Order from '../models/Order.js';
import Product, { isPlanetSodaCategory } from '../models/Product.js';
import Inventory from '../models/Inventory.js';
import PriceConfig from '../models/PriceConfig.js';
import PriceHistory from '../models/PriceHistory.js';
import Transaction from '../models/Transaction.js';
import User from '../models/User.js';
import {
  emitInventoryUpdated,
  emitPriceUpdated,
  emitShopDataReset,
} from '../sockets/socket.js';

const roundCurrency = (value) => Math.round((Number(value) || 0) * 100) / 100;

/**
 * Aggregate per-product quantity and revenue from a list of non-cancelled orders.
 */
const aggregateOrderProducts = (orders) => {
  const byProduct = new Map();

  for (const order of orders) {
    for (const item of order.items || []) {
      const key = String(item.productId || item.productName);
      const existing = byProduct.get(key) || {
        productId: item.productId ? String(item.productId) : null,
        productName: item.productName,
        category: item.category || 'Fresh Beverages',
        bottles: 0,
        spent: 0,
        ordersCount: 0,
      };

      existing.bottles += item.quantity || 0;
      existing.spent = roundCurrency(existing.spent + (item.lineTotal || 0));
      existing.ordersCount += 1;
      byProduct.set(key, existing);
    }
  }

  return Array.from(byProduct.values())
    .map((entry) => ({
      ...entry,
      avgUnitPrice: entry.bottles > 0 ? roundCurrency(entry.spent / entry.bottles) : 0,
    }))
    .sort((a, b) => b.bottles - a.bottles || b.spent - a.spent);
};

/**
 * Build spending / sales daily timeline across chronological orders.
 */
const buildDailyTimeline = (orders, daysLimit = 14) => {
  const dailyMap = new Map();

  for (const order of orders) {
    const dt = new Date(order.createdAt);
    const isoDay = dt.toISOString().slice(0, 10);
    const label = dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });

    const existing = dailyMap.get(isoDay) || {
      date: isoDay,
      label,
      orders: 0,
      bottles: 0,
      amount: 0,
    };

    existing.orders += 1;
    existing.bottles += order.totalQuantity || 0;
    existing.amount = roundCurrency(existing.amount + (order.totalAmount || 0));
    dailyMap.set(isoDay, existing);
  }

  return Array.from(dailyMap.values())
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-daysLimit);
};

/**
 * Analytics summary tailored for the signed-in Customer.
 */
export const getCustomerAnalytics = async (customerId) => {
  const [orders, activeProducts, inventories, configs] = await Promise.all([
    Order.find({ customerId }).sort({ createdAt: 1 }).lean(),
    Product.find({ status: 'active' }).sort({ createdAt: 1 }).lean(),
    Inventory.find({}).lean(),
    PriceConfig.find({}).lean(),
  ]);

  const activeOrders = orders.filter((o) => o.orderStatus !== 'cancelled');
  const cancelledOrders = orders.filter((o) => o.orderStatus === 'cancelled').length;
  const completedOrders = activeOrders.filter((o) => o.orderStatus === 'completed').length;
  const pendingCollectionOrders = activeOrders.filter(
    (o) => o.orderStatus === 'confirmed' || o.orderStatus === 'ready_for_collection'
  ).length;

  const totalSpent = roundCurrency(
    activeOrders.reduce((sum, o) => sum + (o.totalAmount || 0), 0)
  );
  const totalBottles = activeOrders.reduce((sum, o) => sum + (o.totalQuantity || 0), 0);
  const avgOrderValue =
    activeOrders.length > 0 ? roundCurrency(totalSpent / activeOrders.length) : 0;

  const favoriteBeverages = aggregateOrderProducts(activeOrders);
  const spendingTimeline = buildDailyTimeline(activeOrders, 14);

  const invMap = new Map(inventories.map((i) => [String(i.productId), i]));
  const cfgMap = new Map(configs.map((c) => [String(c.productId), c]));

  const liveDrinks = activeProducts.map((p) => {
    const inv = invMap.get(String(p._id));
    const cfg = cfgMap.get(String(p._id));
    const availableStock = inv?.availableStock ?? 0;
    const lowStockThreshold = inv?.lowStockThreshold ?? 10;
    const piecesSold = (inv?.soldStock ?? 0) + (inv?.reservedStock ?? 0);
    const isLowStock = availableStock <= lowStockThreshold;
    return {
      _id: p._id,
      name: p.name,
      currentPrice: p.currentPrice,
      minPrice: p.minPrice,
      maxPrice: p.maxPrice,
      availableStock,
      piecesSold,
      isLowStock,
      demandState: isLowStock ? 'HIGH' : cfg?.currentDemandState || 'NORMAL',
    };
  });

  const inStockDrinks = liveDrinks.filter((d) => d.availableStock > 0);
  const bestValueDrink =
    [...inStockDrinks].sort((a, b) => a.currentPrice - b.currentPrice)[0] || null;
  const hottestDrink =
    [...liveDrinks].sort((a, b) => b.piecesSold - a.piecesSold)[0] || null;

  return {
    summary: {
      totalOrders: activeOrders.length,
      completedOrders,
      pendingCollectionOrders,
      cancelledOrders,
      totalBottles,
      totalSpent,
      avgOrderValue,
    },
    favoriteBeverages,
    spendingTimeline,
    highlights: {
      bestValueDrink,
      hottestDrink,
      favoriteDrinkName: favoriteBeverages[0]?.productName || null,
    },
  };
};

/**
 * Store-level analytics ready for the shared Shop Owner dashboard.
 */
export const getOwnerAnalytics = async () => {
  const [orders, heatmapSnapshots, products, inventories, configs, recentHistory] = await Promise.all([
    Order.find({}).sort({ createdAt: 1 }).lean(),
    HeatmapOrderSnapshot.find({}).sort({ createdAt: 1 }).lean(),
    Product.find({}).sort({ createdAt: 1 }).lean(),
    Inventory.find({}).lean(),
    PriceConfig.find({}).lean(),
    PriceHistory.find({}).sort({ createdAt: -1 }).limit(100).lean(),
  ]);

  const activeOrders = orders.filter((o) => o.orderStatus !== 'cancelled');
  const completedOrders = activeOrders.filter((o) => o.orderStatus === 'completed');
  const pendingOrders = activeOrders.filter(
    (o) => o.orderStatus === 'confirmed' || o.orderStatus === 'ready_for_collection'
  );

  const totalRevenue = roundCurrency(
    activeOrders.reduce((sum, o) => sum + (o.totalAmount || 0), 0)
  );
  const collectedRevenue = roundCurrency(
    completedOrders.reduce((sum, o) => sum + (o.totalAmount || 0), 0)
  );
  const pendingRevenue = roundCurrency(
    pendingOrders.reduce((sum, o) => sum + (o.totalAmount || 0), 0)
  );
  const totalBottlesOrdered = activeOrders.reduce((sum, o) => sum + (o.totalQuantity || 0), 0);

  const invMap = new Map(inventories.map((i) => [String(i.productId), i]));
  const cfgMap = new Map(configs.map((c) => [String(c.productId), c]));
  const salesMap = new Map(
    aggregateOrderProducts(activeOrders).map((s) => [s.productId || s.productName, s])
  );

  const productPerformance = products.map((p) => {
    const idStr = String(p._id);
    const inv = invMap.get(idStr);
    const cfg = cfgMap.get(idStr);
    const sales = salesMap.get(idStr);
    const availableStock = inv?.availableStock ?? 0;
    const lowStockThreshold = inv?.lowStockThreshold ?? 10;
    const isLowStock = availableStock <= lowStockThreshold;

    return {
      productId: p._id,
      name: p.name,
      category: p.category,
      status: p.status,
      currentPrice: p.currentPrice,
      minPrice: p.minPrice,
      maxPrice: p.maxPrice,
      increaseAmount: cfg?.increaseAmount ?? 2,
      continuousPurchaseEnabled: cfg?.continuousPurchaseEnabled ?? true,
      continuousPurchaseAmount: cfg?.continuousPurchaseAmount ?? null,
      availableStock,
      reservedStock: inv?.reservedStock ?? 0,
      soldStock: inv?.soldStock ?? 0,
      piecesSold: (inv?.soldStock ?? 0) + (inv?.reservedStock ?? 0),
      servingSizeMl: inv?.servingSizeMl ?? 250,
      tankCapacityLitres: inv?.tankCapacityLitres ?? 16,
      isLowStock,
      demandState: isLowStock ? 'HIGH' : cfg?.currentDemandState || 'NORMAL',
      bottlesOrdered: sales?.bottles ?? 0,
      revenue: sales?.spent ?? 0,
    };
  });

  const pricingBreakdown = recentHistory.reduce(
    (acc, item) => {
      if (item.changeType === 'AUTO_INCREASE') acc.autoIncreases += 1;
      else if (item.changeType === 'AUTO_DECREASE') acc.autoDecreases += 1;
      else if (
        item.changeType === 'AUTO_PRICE_BREAK' ||
        item.changeType === 'MANUAL_PRICE_BREAK'
      ) {
        acc.priceBreaks += 1;
      }
      return acc;
    },
    { autoIncreases: 0, autoDecreases: 0, priceBreaks: 0 }
  );

  const seenHeatmapIds = new Set(orders.map((o) => String(o._id)));
  const heatmapOrders = [
    ...orders.map((o) => ({
      _id: String(o._id),
      createdAt: o.createdAt,
      totalAmount: o.totalAmount,
      orderStatus: o.orderStatus,
    })),
    ...heatmapSnapshots
      .filter((s) => !seenHeatmapIds.has(String(s.sourceOrderId)))
      .map((s) => ({
        _id: String(s.sourceOrderId),
        createdAt: s.createdAt,
        totalAmount: s.totalAmount,
        orderStatus: s.orderStatus,
      })),
  ];

  return {
    summary: {
      totalOrders: activeOrders.length,
      completedOrders: completedOrders.length,
      pendingOrders: pendingOrders.length,
      cancelledOrders: orders.length - activeOrders.length,
      totalBottlesOrdered,
      totalRevenue,
      collectedRevenue,
      pendingRevenue,
      lowStockCount: productPerformance.filter((p) => p.isLowStock).length,
    },
    productPerformance,
    revenueTimeline: buildDailyTimeline(activeOrders, 30),
    pricingBreakdown,
    heatmapOrders,
  };
};

/**
 * Platform-wide analytics ready for the shared Admin dashboard.
 */
export const getAdminAnalytics = async () => {
  const [users, ownerAnalytics, totalPriceLogs] = await Promise.all([
    User.find({}).select('role status createdAt').lean(),
    getOwnerAnalytics(),
    PriceHistory.countDocuments(),
  ]);

  const userCounts = users.reduce(
    (acc, u) => {
      acc.totalUsers += 1;
      if (u.status === 'active') acc.activeUsers += 1;
      if (u.role === 'customer') acc.customers += 1;
      else if (u.role === 'owner') acc.owners += 1;
      else if (u.role === 'admin') acc.admins += 1;
      return acc;
    },
    { totalUsers: 0, activeUsers: 0, customers: 0, owners: 0, admins: 0 }
  );

  return {
    users: userCounts,
    market: ownerAnalytics.summary,
    totalPriceLogs,
    topProducts: ownerAnalytics.productPerformance,
    revenueTimeline: ownerAnalytics.revenueTimeline,
  };
};

/**
 * Wipe past sales, orders, transactions, price logs, and demand history for a brand-new day,
 * resetting each drink to its starting base price and zeroing daily inventory usage counters.
 */
export const resetNewDayAnalytics = async ({ resetTanksToZero = false } = {}) => {
  const [orderRes, txRes, demandRes, historyRes] = await Promise.all([
    Order.deleteMany({}),
    Transaction.deleteMany({}),
    DemandEvent.deleteMany({}),
    PriceHistory.deleteMany({}),
    HeatmapOrderSnapshot.deleteMany({}),
  ]);

  const [products, configs, inventories] = await Promise.all([
    Product.find({}).sort({ createdAt: 1 }).lean(),
    PriceConfig.find({}).lean(),
    Inventory.find({}).select('-movementHistory').lean(),
  ]);

  const cfgByProduct = new Map(configs.map((c) => [String(c.productId), c]));
  const invByProduct = new Map(inventories.map((i) => [String(i.productId), i]));

  const now = new Date();
  const productOps = [];
  const configOps = [];
  const inventoryOps = [];
  const initialLogs = [];
  const priceUpdates = [];

  for (const product of products) {
    const pid = String(product._id);
    const cfg = cfgByProduct.get(pid);
    const inv = invByProduct.get(pid);
    const isSoda = product.pricingMode === 'dynamic_soda' || isPlanetSodaCategory(product.category);

    const prodMin = Math.max(1, Math.round(Number(product.minPrice ?? (isSoda ? 25 : product.currentPrice ?? 1))));
    const prodMax = Math.max(prodMin, Math.round(Number(product.maxPrice ?? (isSoda ? 35 : prodMin))));
    const rawStart = isSoda
      ? Math.round(Number(cfg?.initialPrice ?? prodMin))
      : Math.round(Number(product.zohoPosSellingPrice ?? product.currentPrice ?? prodMin));
    const startPrice = Math.min(prodMax, Math.max(prodMin, rawStart));
    const previousPrice = product.currentPrice;

    if (product.currentPrice !== startPrice) {
      productOps.push({
        updateOne: {
          filter: { _id: product._id },
          update: { $set: { currentPrice: startPrice } },
        },
      });
    }

    if (cfg) {
      configOps.push({
        updateOne: {
          filter: { _id: cfg._id },
          update: {
            $set: {
              minPrice: prodMin,
              maxPrice: prodMax,
              initialPrice: startPrice,
              ordersSinceLastStep: 0,
              currentDemandState: 'NORMAL',
              lastPriceChangeAt: null,
              lastAutoBreakAt: null,
              lastEvaluatedAt: null,
            },
          },
        },
      });
    }

    initialLogs.push({
      productId: product._id,
      previousPrice: startPrice,
      newPrice: startPrice,
      reason: 'New day starting market price',
      changeType: 'INITIAL',
      demandState: 'NORMAL',
      createdAt: now,
    });

    if (inv) {
      const nextAvailable = resetTanksToZero ? 0 : Math.max(0, Number(inv.availableStock) || 0);
      inventoryOps.push({
        updateOne: {
          filter: { _id: inv._id },
          update: {
            $set: {
              availableStock: nextAvailable,
              totalStock: nextAvailable,
              ...(resetTanksToZero ? { lowStockThreshold: 0 } : {}),
              reservedStock: 0,
              soldStock: 0,
              damagedStock: 0,
              expiredStock: 0,
              movementHistory: [],
            },
          },
        },
      });
    }

    priceUpdates.push({
      productId: pid,
      name: product.name,
      previousPrice,
      newPrice: startPrice,
      delta: roundCurrency(startPrice - previousPrice),
      direction: startPrice < previousPrice ? 'down' : startPrice > previousPrice ? 'up' : 'neutral',
      changeType: 'INITIAL',
      demandState: 'NORMAL',
      reason: 'New day starting market price',
      createdAt: now,
    });
  }

  await Promise.all([
    productOps.length > 0 ? Product.bulkWrite(productOps, { ordered: false }) : null,
    configOps.length > 0 ? PriceConfig.bulkWrite(configOps, { ordered: false }) : null,
    inventoryOps.length > 0 ? Inventory.bulkWrite(inventoryOps, { ordered: false }) : null,
    initialLogs.length > 0 ? PriceHistory.insertMany(initialLogs, { ordered: false }) : null,
  ]);

  for (const inv of inventories) {
    const nextAvailable = resetTanksToZero ? 0 : Math.max(0, Number(inv.availableStock) || 0);
    emitInventoryUpdated({ ...inv, availableStock: nextAvailable, totalStock: nextAvailable });
  }
  for (const update of priceUpdates) {
    emitPriceUpdated(update);
  }

  emitShopDataReset({
    resetTanksToZero: Boolean(resetTanksToZero),
    resetProducts: products.length,
  });

  return {
    deletedOrders: orderRes.deletedCount || 0,
    deletedTransactions: txRes.deletedCount || 0,
    deletedDemandEvents: demandRes.deletedCount || 0,
    deletedPriceHistory: historyRes.deletedCount || 0,
    resetProducts: products.length,
    resetTanksToZero: Boolean(resetTanksToZero),
  };
};
