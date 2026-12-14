import crypto from 'node:crypto';
import mongoose from 'mongoose';
import Order from '../models/Order.js';
import Product, {
  SE_POS_CATEGORIES,
  isPlanetSodaCategory,
  resolveParentCategory,
} from '../models/Product.js';
import Transaction from '../models/Transaction.js';
import { emitNewOrder, emitOrderStatusUpdated } from '../sockets/socket.js';
import { ApiError } from '../utils/ApiError.js';
import {
  deductWholeStockForPosSale,
  ensureMissingInventoriesForProducts,
  releaseReservedStockForItems,
} from './inventory.service.js';
import {
  deductLocalIngredientsForOrder,
  listLocalInventoryOverview,
  restoreLocalIngredientsForOrder,
} from './localInventory.service.js';
import { evaluateAndAdjustPrice } from './pricing.service.js';

const LEGACY_SEEDED_SODA_NAMES = ['mango', 'orange', 'grapes', 'pineapple'];
const LEGACY_SODA_CATEGORIES = new Set([
  'fresh beverages',
  'fresh drinks',
  'beverages',
  'fresh sodas',
  'tropical juices',
  'citrus juices',
  'orchard juices',
]);

const roundCurrency = (value) => Math.round(Number(value || 0) * 100) / 100;

const generatePosBillNumber = () => {
  const now = new Date();
  const datePart = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(
    now.getDate()
  ).padStart(2, '0')}`;
  const randomPart = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `SEPOS-${datePart}-${randomPart}`;
};

const generatePosCollectionCode = () => crypto.randomBytes(3).toString('hex').toUpperCase();

/**
 * Remove unmapped legacy seeded sodas (Mango, Orange, Grapes, Pineapple without a Zoho item ID)
 * and keep only new "planet Sodas" on dynamic ₹25–₹35 + 16 L tank mode while locking all other
 * categories to fixed_pos + retail_unit.
 */
export const removeLegacySeededSodas = async () => {
  const candidates = await Product.find({
    name: { $in: [/^mango$/i, /^orange$/i, /^grapes$/i, /^pineapple$/i] },
  });

  const toDeleteIds = [];
  for (const p of candidates) {
    const cleanName = String(p.name || '').trim().toLowerCase();
    const cleanCat = String(p.category || '').trim().toLowerCase();
    const isUnmappedLegacy = !p.zohoItemId;
    const isLegacyCategory = LEGACY_SODA_CATEGORIES.has(cleanCat);
    if (LEGACY_SEEDED_SODA_NAMES.includes(cleanName) && (isUnmappedLegacy || isLegacyCategory)) {
      toDeleteIds.push(p._id);
    }
  }

  if (toDeleteIds.length === 0) {
    return { removedCount: 0 };
  }

  const Inventory = (await import('../models/Inventory.js')).default;
  const PriceConfig = (await import('../models/PriceConfig.js')).default;
  const PriceHistory = (await import('../models/PriceHistory.js')).default;

  await Promise.all([
    Inventory.deleteMany({ productId: { $in: toDeleteIds } }),
    PriceConfig.deleteMany({ productId: { $in: toDeleteIds } }),
    PriceHistory.deleteMany({ productId: { $in: toDeleteIds } }),
    Product.deleteMany({ _id: { $in: toDeleteIds } }),
  ]);

  return { removedCount: toDeleteIds.length };
};

export const categorizeExistingProductsForSePos = async () => {
  const { removedCount } = await removeLegacySeededSodas();
  const products = await Product.find({});
  let migratedSodas = 0;
  let updatedModes = 0;

  for (const product of products) {
    const isSoda = isPlanetSodaCategory(product.category);
    let dirty = false;

    if (isSoda) {
      if (product.category !== 'planet Sodas') {
        product.category = 'planet Sodas';
        migratedSodas += 1;
        dirty = true;
      }
      if (product.pricingMode !== 'dynamic_soda') {
        product.pricingMode = 'dynamic_soda';
        dirty = true;
      }
      if (product.inventoryMode !== 'soda_tank') {
        product.inventoryMode = 'soda_tank';
        dirty = true;
      }
      if (product.parentCategory !== '') {
        product.parentCategory = '';
        dirty = true;
      }
    } else {
      if (LEGACY_SODA_CATEGORIES.has(String(product.category || '').trim().toLowerCase())) {
        product.category = 'Gourmet & Bespoke Foods';
        dirty = true;
      }
      const targetParent = resolveParentCategory(product.category);
      if (product.parentCategory !== targetParent) {
        product.parentCategory = targetParent;
        dirty = true;
      }
      if (product.pricingMode !== 'fixed_pos') {
        product.pricingMode = 'fixed_pos';
        dirty = true;
      }
      if (product.inventoryMode !== 'retail_unit') {
        product.inventoryMode = 'retail_unit';
        dirty = true;
      }
      if (product.zohoPosSellingPrice !== null && product.zohoPosSellingPrice >= 1) {
        if (
          product.currentPrice !== product.zohoPosSellingPrice ||
          product.minPrice !== product.zohoPosSellingPrice ||
          product.maxPrice !== product.zohoPosSellingPrice
        ) {
          product.minPrice = product.zohoPosSellingPrice;
          product.maxPrice = product.zohoPosSellingPrice;
          product.currentPrice = product.zohoPosSellingPrice;
          dirty = true;
        }
      }
    }

    if (dirty) {
      await product.save();
      updatedModes += 1;
    }
  }

  return { removedCount, migratedSodas, updatedModes };
};

let catalogNormalized = false;

/**
 * Return full SE POS catalog (products grouped with stock + ingredient availability),
 * category hierarchy, and today's billing summary.
 */
export const getSePosCatalog = async () => {
  if (!catalogNormalized) {
    await categorizeExistingProductsForSePos();
    catalogNormalized = true;
  }

  const [products, localOverview, recentBills] = await Promise.all([
    Product.find({}).sort({ createdAt: 1 }).lean(),
    listLocalInventoryOverview(),
    Order.find({ orderSource: { $in: ['se_pos', 'counter', 'customer_app'] } })
      .sort({ createdAt: -1 })
      .limit(30)
      .lean(),
  ]);

  await ensureMissingInventoriesForProducts(products.map((p) => p._id));

  const Inventory = (await import('../models/Inventory.js')).default;
  const inventories = await Inventory.find({}).select('-movementHistory').lean();
  const invMap = new Map(inventories.map((i) => [String(i.productId), i]));
  const localProdMap = new Map(
    (localOverview?.products || []).map((p) => [String(p.productId), p])
  );

  const enrichedProducts = products.map((product) => {
    const pid = String(product._id);
    const inv = invMap.get(pid) || {};
    const localInfo = localProdMap.get(pid) || {};
    const isSodaTank =
      product.inventoryMode === 'soda_tank' || isPlanetSodaCategory(product.category);

    return {
      ...product,
      isSodaTank,
      stock: {
        availableStock: inv.availableStock ?? 0,
        reservedStock: inv.reservedStock ?? 0,
        soldStock: inv.soldStock ?? 0,
        lowStockThreshold: inv.lowStockThreshold ?? 10,
        servingSizeMl: inv.servingSizeMl ?? 250,
        tankCapacityLitres: inv.tankCapacityLitres ?? 16,
      },
      recipeStatus: localInfo.ingredientStockStatus || 'no_recipe',
      hasRecipe: Boolean(localInfo.hasRecipe),
      maxMakeableUnits: localInfo.maxMakeableUnits ?? null,
      shortageIngredients: localInfo.shortageIngredients || [],
    };
  });

  // Merge official SE POS category structure with any additional custom categories in DB
  const knownNames = new Set(SE_POS_CATEGORIES.map((c) => c.name.toLowerCase()));
  const extraCategories = [];
  for (const p of enrichedProducts) {
    const cat = String(p.category || '').trim();
    if (cat && !knownNames.has(cat.toLowerCase())) {
      knownNames.add(cat.toLowerCase());
      extraCategories.push({
        name: cat,
        parentCategory: p.parentCategory || '',
        isSodaTank: isPlanetSodaCategory(cat),
      });
    }
  }

  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const completedToday = recentBills.filter(
    (b) => b.orderStatus === 'completed' && new Date(b.createdAt) >= todayStart
  );
  const todayRevenue = roundCurrency(
    completedToday.reduce((sum, b) => sum + Number(b.totalAmount || 0), 0)
  );

  return {
    categories: [...SE_POS_CATEGORIES, ...extraCategories],
    products: enrichedProducts,
    alerts: localOverview?.alerts || { ingredients: [], products: [], totalAlertsCount: 0 },
    todaySummary: {
      billCount: completedToday.length,
      revenue: todayRevenue,
      itemsSold: completedToday.reduce((sum, b) => sum + Number(b.totalQuantity || 0), 0),
    },
    recentBills,
  };
};

/**
 * Process an instant SE POS counter bill:
 * 1. Computes totals at live prices (dynamic ₹25–₹35 for planet Sodas, fixed POS price for all others)
 * 2. Deducts whole-product stock (enforcing tank level only on planet Sodas)
 * 3. Creates Order (`orderSource: 'se_pos'`) & Transaction
 * 4. Deducts Local Inventory recipe ingredients & emits owner alerts if low/out
 * 5. Triggers dynamic demand pricing ONLY for `planet Sodas`
 */
export const createSePosBill = async (
  actingUser,
  {
    items = [],
    paymentMethod = 'counter_cash',
    fulfillmentMode = 'walk_in',
    customerName = 'Walk-in Customer',
    customerPhone = '',
    discountAmount = 0,
    notes = '',
  } = {}
) => {
  if (!Array.isArray(items) || items.length === 0) {
    throw new ApiError(400, 'Add at least one item to the SE POS bill.');
  }

  const mergedMap = new Map();
  for (const item of items) {
    if (!item?.productId || !mongoose.Types.ObjectId.isValid(item.productId)) {
      throw new ApiError(400, 'Invalid product ID in POS bill.');
    }
    const qty = Math.max(1, Math.round(Number(item.quantity || 0)));
    const prev = mergedMap.get(item.productId);
    if (prev) {
      prev.quantity += qty;
    } else {
      mergedMap.set(item.productId, { productId: item.productId, quantity: qty });
    }
  }

  const normalizedInputs = Array.from(mergedMap.values());
  const products = await Product.find({
    _id: { $in: normalizedInputs.map((i) => i.productId) },
  });
  const productMap = new Map(products.map((p) => [String(p._id), p]));

  const snapshotItems = [];
  const stockItems = [];
  const dynamicSodaIds = [];

  for (const input of normalizedInputs) {
    const product = productMap.get(String(input.productId));
    if (!product || product.status !== 'active') {
      throw new ApiError(404, 'One or more selected products are inactive or missing.');
    }

    const unitPrice = roundCurrency(product.currentPrice);
    const lineTotal = roundCurrency(unitPrice * input.quantity);
    const isSodaTank =
      product.inventoryMode === 'soda_tank' || isPlanetSodaCategory(product.category);

    snapshotItems.push({
      productId: product._id,
      productName: product.name,
      category: product.category,
      quantity: input.quantity,
      unitPrice,
      lineTotal,
    });
    stockItems.push({
      productId: product._id,
      productName: product.name,
      quantity: input.quantity,
      isSodaTank,
    });
    if (product.pricingMode === 'dynamic_soda' || isPlanetSodaCategory(product.category)) {
      dynamicSodaIds.push(product._id);
    }
  }

  const subtotal = roundCurrency(snapshotItems.reduce((sum, i) => sum + i.lineTotal, 0));
  const cleanDiscount = roundCurrency(Math.min(subtotal, Math.max(0, Number(discountAmount || 0))));
  const totalAmount = Math.max(1, roundCurrency(subtotal - cleanDiscount));
  const totalQuantity = snapshotItems.reduce((sum, i) => sum + i.quantity, 0);

  const orderId = new mongoose.Types.ObjectId();
  const billNumber = generatePosBillNumber();
  const collectionCode = generatePosCollectionCode();
  const now = new Date();

  await deductWholeStockForPosSale(stockItems, {
    userId: actingUser?._id || null,
    orderId: orderId.toString(),
    billNumber,
  });

  const order = await Order.create({
    _id: orderId,
    billNumber,
    collectionCode,
    customerId: actingUser._id,
    customerName: String(customerName || 'Walk-in Customer').trim(),
    customerPhone: String(customerPhone || '').trim(),
    orderSource: 'se_pos',
    fulfillmentMode,
    paymentMethod,
    discountAmount: cleanDiscount,
    items: snapshotItems,
    totalQuantity,
    totalAmount,
    orderStatus: 'completed',
    paymentStatus: 'paid',
    collectionStatus: 'collected',
    collectedAt: now,
    notes: String(notes || '').trim(),
  });

  await Transaction.create({
    orderId: order._id,
    customerId: actingUser._id,
    billNumber,
    amount: totalAmount,
    paymentMethod,
    status: 'completed',
    collectedBy: actingUser._id,
  });

  const ingredientDeductionResult = await deductLocalIngredientsForOrder(snapshotItems, {
    orderId: order._id,
    billNumber,
    userId: actingUser?._id || null,
    source: 'snack_exchange_order',
  }).catch((err) => {
    console.warn('[SE POS INGREDIENT DEDUCT]', err.message);
    return { deductions: [] };
  });

  await Promise.all(
    dynamicSodaIds.map((pid) =>
      evaluateAndAdjustPrice(pid, {
        evaluatedBy: 'ORDER_EVENT',
        userId: actingUser?._id || null,
      }).catch(() => null)
    )
  );

  const populatedOrder = await Order.findById(order._id)
    .populate('customerId', 'name email phone')
    .lean();
  emitNewOrder(populatedOrder);

  return {
    bill: populatedOrder,
    ingredientDeductions: ingredientDeductionResult?.deductions || [],
    catalog: await getSePosCatalog(),
  };
};

/**
 * List SE POS bills and daily summary.
 */
export const getSePosBills = async ({ limit = 50 } = {}) => {
  const bills = await Order.find({
    orderSource: { $in: ['se_pos', 'counter', 'customer_app'] },
  })
    .sort({ createdAt: -1 })
    .limit(Math.min(100, Math.max(1, Number(limit || 50))))
    .lean();
  return { bills };
};

/**
 * Void a SE POS bill cleanly and restore both whole-product stock and Local Inventory ingredients.
 */
export const voidSePosBill = async (orderId, actingUser, { reason = 'Voided at SE POS' } = {}) => {
  if (!mongoose.Types.ObjectId.isValid(orderId)) {
    throw new ApiError(400, 'Invalid bill ID format.');
  }

  const order = await Order.findById(orderId);
  if (!order) {
    throw new ApiError(404, 'POS bill not found.');
  }
  if (order.orderStatus === 'cancelled') {
    throw new ApiError(400, 'This bill has already been voided.');
  }

  // Restore soda tank / retail shelf stock back cleanly
  const Inventory = (await import('../models/Inventory.js')).default;
  for (const item of order.items) {
    await Inventory.findOneAndUpdate(
      { productId: item.productId },
      [
        {
          $set: {
            availableStock: { $add: ['$availableStock', item.quantity] },
            soldStock: { $max: [0, { $subtract: ['$soldStock', item.quantity] }] },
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
                        reason: `Voided SE POS Bill ${order.billNumber}: ${reason}`,
                        performedBy: actingUser?._id || null,
                        referenceId: String(order._id),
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
      ]
    );
  }

  await restoreLocalIngredientsForOrder(order._id, {
    userId: actingUser?._id || null,
    reason,
  }).catch(() => null);

  order.orderStatus = 'cancelled';
  order.collectionStatus = 'cancelled';
  order.paymentStatus = 'refunded';
  order.cancelReason = reason;
  order.cancelledAt = new Date();
  await order.save();

  await Transaction.findOneAndUpdate(
    { orderId: order._id },
    { $set: { status: 'refunded' } }
  );

  emitOrderStatusUpdated(order);
  return {
    bill: order,
    catalog: await getSePosCatalog(),
  };
};
