import mongoose from 'mongoose';
import Ingredient, { INGREDIENT_UNITS } from '../models/Ingredient.js';
import Order from '../models/Order.js';
import Product from '../models/Product.js';
import ProductRecipe from '../models/ProductRecipe.js';
import PurchaseEntry from '../models/PurchaseEntry.js';
import {
  emitLocalInventoryAlert,
  emitLocalInventoryUpdated,
} from '../sockets/socket.js';
import { ApiError } from '../utils/ApiError.js';
import { syncProductsFromZoho } from './zohoProduct.service.js';

const roundQty = (value) => Math.round(Number(value || 0) * 1000) / 1000;

const UNIT_FAMILY = {
  g: { family: 'mass', factor: 1 },
  kg: { family: 'mass', factor: 1000 },
  ml: { family: 'volume', factor: 1 },
  l: { family: 'volume', factor: 1000 },
  pcs: { family: 'count', factor: 1 },
};

export const areUnitsCompatible = (unitA, unitB) => {
  const a = UNIT_FAMILY[unitA];
  const b = UNIT_FAMILY[unitB];
  return Boolean(a && b && a.family === b.family);
};

export const convertIngredientUnits = (qty, fromUnit, toUnit) => {
  const numeric = Number(qty || 0);
  if (!Number.isFinite(numeric)) return 0;
  if (fromUnit === toUnit) return roundQty(numeric);
  if (!areUnitsCompatible(fromUnit, toUnit)) {
    throw new ApiError(
      400,
      `Unit "${fromUnit}" is not compatible with ingredient unit "${toUnit}".`
    );
  }
  const baseQty = numeric * UNIT_FAMILY[fromUnit].factor;
  return roundQty(baseQty / UNIT_FAMILY[toUnit].factor);
};

const isDateExpired = (expiryDate) => {
  if (!expiryDate) return false;
  const d = new Date(expiryDate);
  if (Number.isNaN(d.getTime())) return false;
  const endOfDay = new Date(d);
  endOfDay.setUTCHours(23, 59, 59, 999);
  return Date.now() > endOfDay.getTime();
};

const getIngredientStockStatus = (ing) => {
  if (isDateExpired(ing.expiryDate)) return 'expired';
  if (Number(ing.currentStock || 0) <= 0) return 'out_of_stock';
  if (Number(ing.currentStock || 0) <= Number(ing.lowStockThreshold || 0)) return 'low_stock';
  return 'in_stock';
};

const computeRecipeAvailability = (recipe, ingredientMap) => {
  if (!recipe || !Array.isArray(recipe.ingredients) || recipe.ingredients.length === 0) {
    return {
      hasRecipe: false,
      maxMakeableUnits: null,
      ingredientStockStatus: 'no_recipe',
      hasExpiredIngredient: false,
      shortageIngredients: [],
      lowIngredients: [],
    };
  }

  let minMakeable = Infinity;
  let requiredCount = 0;
  let hasExpiredIngredient = false;
  const shortageIngredients = [];
  const lowIngredients = [];

  for (const line of recipe.ingredients) {
    if (line.isOptional) {
      continue;
    }
    requiredCount += 1;
    const ing = ingredientMap.get(String(line.ingredientId));
    if (!ing) {
      minMakeable = 0;
      shortageIngredients.push({
        ingredientId: String(line.ingredientId),
        ingredientName: line.ingredientName,
        requiredPerUnit: line.quantityPerUnit,
        requiredUnit: line.unit,
        available: 0,
        availableUnit: line.unit,
      });
      continue;
    }

    const expired = isDateExpired(ing.expiryDate);
    if (expired) hasExpiredIngredient = true;
    const usableStock = expired ? 0 : ing.currentStock;
    const availableInRecipeUnit = convertIngredientUnits(usableStock, ing.unit, line.unit);
    const possibleUnits =
      line.quantityPerUnit > 0
        ? Math.floor(availableInRecipeUnit / line.quantityPerUnit)
        : 0;
    if (possibleUnits < minMakeable) {
      minMakeable = possibleUnits;
    }

    const ingStatus = getIngredientStockStatus(ing);
    if (expired || possibleUnits <= 0 || ing.currentStock <= 0) {
      shortageIngredients.push({
        ingredientId: String(ing._id),
        ingredientName: ing.name,
        requiredPerUnit: line.quantityPerUnit,
        requiredUnit: line.unit,
        available: usableStock,
        availableUnit: ing.unit,
        isExpired: expired,
      });
    } else if (ingStatus === 'low_stock' || possibleUnits <= 3) {
      lowIngredients.push({
        ingredientId: String(ing._id),
        ingredientName: ing.name,
        possibleUnits,
        available: ing.currentStock,
        availableUnit: ing.unit,
      });
    }
  }

  const maxMakeableUnits =
    requiredCount === 0
      ? 999
      : Number.isFinite(minMakeable)
        ? Math.max(0, minMakeable)
        : 0;
  let ingredientStockStatus = 'ready';
  if (requiredCount > 0 && (maxMakeableUnits <= 0 || shortageIngredients.length > 0)) {
    ingredientStockStatus = 'out_of_stock';
  } else if (lowIngredients.length > 0) {
    ingredientStockStatus = 'low_stock';
  }

  return {
    hasRecipe: true,
    maxMakeableUnits,
    ingredientStockStatus,
    hasExpiredIngredient,
    shortageIngredients,
    lowIngredients,
  };
};

/**
 * Retrieve complete Local Inventory overview: raw ingredients, Zoho-synced products + recipes, and shortage alerts.
 */
export const listLocalInventoryOverview = async () => {
  const [ingredients, products, recipes] = await Promise.all([
    Ingredient.find({}).select('-history').sort({ nameLower: 1 }).lean(),
    Product.find({}).sort({ createdAt: 1 }).lean(),
    ProductRecipe.find({}).lean(),
  ]);

  const ingredientMap = new Map(ingredients.map((ing) => [String(ing._id), ing]));
  const recipeByProduct = new Map(recipes.map((r) => [String(r.productId), r]));

  // Count how many products use each ingredient
  const usageCountMap = new Map();
  for (const recipe of recipes) {
    for (const line of recipe.ingredients || []) {
      const id = String(line.ingredientId);
      usageCountMap.set(id, (usageCountMap.get(id) || 0) + 1);
    }
  }

  const enrichedIngredients = ingredients.map((ing) => ({
    ...ing,
    isExpired: isDateExpired(ing.expiryDate),
    stockStatus: getIngredientStockStatus(ing),
    usedInProductsCount: usageCountMap.get(String(ing._id)) || 0,
  }));

  const enrichedProducts = products.map((product) => {
    const recipe = recipeByProduct.get(String(product._id)) || null;
    const availability = computeRecipeAvailability(recipe, ingredientMap);
    return {
      productId: String(product._id),
      name: product.name,
      category: product.category,
      status: product.status,
      sku: product.sku || '',
      isZohoSynced: Boolean(product.zohoItemId),
      zohoItemId: product.zohoItemId || '',
      zohoItemName: product.zohoItemName || '',
      zohoPosSellingPrice: product.zohoPosSellingPrice ?? null,
      currentPrice: product.currentPrice,
      recipe: recipe
        ? {
            _id: recipe._id,
            notes: recipe.notes || '',
            ingredients: recipe.ingredients.map((line) => {
              const matchedIng = ingredientMap.get(String(line.ingredientId));
              return {
                ingredientId: String(line.ingredientId),
                ingredientName: matchedIng?.name || line.ingredientName,
                quantityPerUnit: line.quantityPerUnit,
                unit: line.unit,
                isOptional: Boolean(line.isOptional),
                availableStock: matchedIng?.currentStock ?? 0,
                availableUnit: matchedIng?.unit || line.unit,
                stockStatus: matchedIng ? getIngredientStockStatus(matchedIng) : 'out_of_stock',
              };
            }),
          }
        : null,
      ...availability,
    };
  });

  const ingredientAlerts = enrichedIngredients
    .filter((ing) => ing.stockStatus !== 'in_stock')
    .map((ing) => ({
      kind: 'ingredient',
      severity: ing.stockStatus === 'out_of_stock' ? 'OUT_OF_STOCK' : 'LOW_STOCK',
      ingredientId: String(ing._id),
      name: ing.name,
      currentStock: ing.currentStock,
      unit: ing.unit,
      lowStockThreshold: ing.lowStockThreshold,
    }));

  const productAlerts = enrichedProducts
    .filter(
      (p) =>
        p.hasRecipe &&
        (p.ingredientStockStatus === 'out_of_stock' || p.ingredientStockStatus === 'low_stock')
    )
    .map((p) => ({
      kind: 'product',
      severity: p.ingredientStockStatus === 'out_of_stock' ? 'OUT_OF_STOCK' : 'LOW_STOCK',
      productId: p.productId,
      name: p.name,
      isZohoSynced: p.isZohoSynced,
      maxMakeableUnits: p.maxMakeableUnits,
      shortageIngredients: p.shortageIngredients,
      lowIngredients: p.lowIngredients,
    }));

  const summary = {
    totalIngredients: enrichedIngredients.length,
    inStockCount: enrichedIngredients.filter((i) => i.stockStatus === 'in_stock').length,
    lowStockCount: enrichedIngredients.filter((i) => i.stockStatus === 'low_stock').length,
    outOfStockCount: enrichedIngredients.filter((i) => i.stockStatus === 'out_of_stock').length,
    totalProducts: enrichedProducts.length,
    zohoSyncedProductsCount: enrichedProducts.filter((p) => p.isZohoSynced).length,
    recipesConfiguredCount: enrichedProducts.filter((p) => p.hasRecipe).length,
    affectedProductsCount: productAlerts.length,
  };

  return {
    summary,
    ingredients: enrichedIngredients,
    products: enrichedProducts,
    alerts: {
      ingredients: ingredientAlerts,
      products: productAlerts,
      totalAlertsCount: ingredientAlerts.length + productAlerts.length,
    },
  };
};

const emitAlertSnapshotIfAny = async (extraMessage = '') => {
  const overview = await listLocalInventoryOverview();
  emitLocalInventoryUpdated({ summary: overview.summary, alerts: overview.alerts });

  if (overview.alerts.totalAlertsCount > 0) {
    emitLocalInventoryAlert({
      message:
        extraMessage ||
        `${overview.alerts.ingredients.length} ingredient(s) and ${overview.alerts.products.length} product(s) need restocking.`,
      alerts: overview.alerts,
    });
  }
  return overview;
};

/**
 * Create a new local raw ingredient.
 */
export const createIngredient = async (payload, actingUser = null) => {
  const cleanName = String(payload.name || '').trim();
  if (!cleanName) {
    throw new ApiError(400, 'Ingredient name is required.');
  }

  const existing = await Ingredient.findOne({ nameLower: cleanName.toLowerCase() });
  if (existing) {
    throw new ApiError(409, `Ingredient "${cleanName}" already exists in Local Inventory.`);
  }

  const initialStock = roundQty(Math.max(0, Number(payload.currentStock || 0)));
  const lowStockThreshold = roundQty(Math.max(0, Number(payload.lowStockThreshold ?? 100)));
  const purchaseCost = Math.max(0, Number(payload.purchaseCost || 0));
  const expiryDate = payload.expiryDate ? new Date(payload.expiryDate) : null;
  const unit = INGREDIENT_UNITS.includes(payload.unit) ? payload.unit : 'g';

  const ingredient = await Ingredient.create({
    name: cleanName,
    nameLower: cleanName.toLowerCase(),
    unit,
    currentStock: initialStock,
    lowStockThreshold,
    purchaseCost,
    expiryDate: expiryDate && !Number.isNaN(expiryDate.getTime()) ? expiryDate : null,
    notes: String(payload.notes || '').trim(),
    history: [
      {
        type: 'INITIAL_STOCK',
        quantityChange: initialStock,
        previousStock: 0,
        newStock: initialStock,
        note: 'Initial ingredient stock added by owner',
        performedBy: actingUser?._id || null,
      },
    ],
  });

  const overview = await emitAlertSnapshotIfAny();

  if (purchaseCost > 0) {
    await PurchaseEntry.create({
      itemType: 'ingredient',
      itemId: ingredient._id,
      itemName: ingredient.name,
      quantity: initialStock,
      unit: ingredient.unit,
      purchaseCost,
      expiryDate: ingredient.expiryDate || null,
      note: 'Opening ingredient purchase',
      purchasedBy: actingUser?._id || null,
      purchasedByName: actingUser?.name || '',
    });
  }

  return { ingredient, ...overview };
};

/**
 * Update, restock, or adjust an existing ingredient cleanly.
 */
export const updateIngredient = async (ingredientId, payload, actingUser = null) => {
  if (!mongoose.Types.ObjectId.isValid(ingredientId)) {
    throw new ApiError(400, 'Invalid ingredient ID format.');
  }

  const ingredient = await Ingredient.findById(ingredientId);
  if (!ingredient) {
    throw new ApiError(404, 'Ingredient not found.');
  }

  if (payload.name !== undefined) {
    const cleanName = String(payload.name || '').trim();
    if (!cleanName) throw new ApiError(400, 'Ingredient name cannot be empty.');
    const dup = await Ingredient.findOne({
      _id: { $ne: ingredient._id },
      nameLower: cleanName.toLowerCase(),
    });
    if (dup) {
      throw new ApiError(409, `Another ingredient named "${cleanName}" already exists.`);
    }
    ingredient.name = cleanName;
    ingredient.nameLower = cleanName.toLowerCase();
  }

  if (payload.lowStockThreshold !== undefined) {
    ingredient.lowStockThreshold = roundQty(Math.max(0, Number(payload.lowStockThreshold)));
  }

  if (payload.notes !== undefined) {
    ingredient.notes = String(payload.notes || '').trim();
  }

  if (payload.expiryDate !== undefined) {
    if (!payload.expiryDate) {
      ingredient.expiryDate = null;
    } else {
      const parsed = new Date(payload.expiryDate);
      ingredient.expiryDate = Number.isNaN(parsed.getTime()) ? null : parsed;
    }
  }

  if (payload.purchaseCost !== undefined) {
    const costVal = Math.max(0, Number(payload.purchaseCost || 0));
    if (payload.restockAmount !== undefined) {
      ingredient.purchaseCost = Math.round(((ingredient.purchaseCost || 0) + costVal) * 100) / 100;
    } else {
      ingredient.purchaseCost = Math.round(costVal * 100) / 100;
    }
  }

  if (payload.unit !== undefined && payload.unit !== ingredient.unit) {
    if (!INGREDIENT_UNITS.includes(payload.unit)) {
      throw new ApiError(400, 'Unsupported ingredient unit.');
    }
    if (areUnitsCompatible(ingredient.unit, payload.unit)) {
      ingredient.currentStock = convertIngredientUnits(
        ingredient.currentStock,
        ingredient.unit,
        payload.unit
      );
      ingredient.lowStockThreshold = convertIngredientUnits(
        ingredient.lowStockThreshold,
        ingredient.unit,
        payload.unit
      );
    }
    ingredient.unit = payload.unit;
  }

  const previousStock = ingredient.currentStock;
  let nextStock = previousStock;
  let eventType = '';
  let defaultNote = '';

  if (payload.restockAmount !== undefined) {
    const addQty = roundQty(Number(payload.restockAmount));
    if (!Number.isFinite(addQty) || addQty <= 0) {
      throw new ApiError(400, 'Restock quantity must be greater than 0.');
    }
    nextStock = roundQty(previousStock + addQty);
    eventType = 'RESTOCK';
    defaultNote = `Restocked +${addQty} ${ingredient.unit}`;
  } else if (payload.adjustAmount !== undefined) {
    const delta = roundQty(Number(payload.adjustAmount));
    if (!Number.isFinite(delta) || delta === 0) {
      throw new ApiError(400, 'Adjustment delta cannot be 0.');
    }
    nextStock = roundQty(Math.max(0, previousStock + delta));
    eventType = 'ADJUSTMENT';
    defaultNote = `Adjusted stock (${delta > 0 ? '+' : ''}${delta} ${ingredient.unit})`;
  } else if (payload.currentStock !== undefined) {
    const exactQty = roundQty(Number(payload.currentStock));
    if (!Number.isFinite(exactQty) || exactQty < 0) {
      throw new ApiError(400, 'Stock quantity cannot be negative.');
    }
    nextStock = exactQty;
    eventType = 'ADJUSTMENT';
    defaultNote = `Owner set stock to ${exactQty} ${ingredient.unit}`;
  }

  if (eventType) {
    ingredient.currentStock = nextStock;
    ingredient.history.push({
      type: eventType,
      quantityChange: roundQty(nextStock - previousStock),
      previousStock,
      newStock: nextStock,
      note: String(payload.note || defaultNote).trim(),
      performedBy: actingUser?._id || null,
    });
    if (ingredient.history.length > 100) {
      ingredient.history = ingredient.history.slice(-100);
    }
  }

  await ingredient.save();

  if (payload.purchaseCost !== undefined && Number(payload.purchaseCost) > 0) {
    await PurchaseEntry.create({
      itemType: 'ingredient',
      itemId: ingredient._id,
      itemName: ingredient.name,
      quantity: Number(payload.restockAmount || payload.adjustAmount || 0),
      unit: ingredient.unit,
      purchaseCost: Math.round(Number(payload.purchaseCost) * 100) / 100,
      expiryDate: ingredient.expiryDate || null,
      note: String(payload.note || 'Ingredient restock purchase').trim(),
      purchasedBy: actingUser?._id || null,
      purchasedByName: actingUser?.name || '',
    });
  }

  // Keep recipe display names synced if ingredient was renamed
  if (payload.name !== undefined) {
    await ProductRecipe.updateMany(
      { 'ingredients.ingredientId': ingredient._id },
      { $set: { 'ingredients.$[elem].ingredientName': ingredient.name } },
      { arrayFilters: [{ 'elem.ingredientId': ingredient._id }] }
    );
  }

  const overview = await emitAlertSnapshotIfAny();

  if (purchaseCost > 0) {
    await PurchaseEntry.create({
      itemType: 'ingredient',
      itemId: ingredient._id,
      itemName: ingredient.name,
      quantity: initialStock,
      unit: ingredient.unit,
      purchaseCost,
      expiryDate: ingredient.expiryDate || null,
      note: 'Opening ingredient purchase',
      purchasedBy: actingUser?._id || null,
      purchasedByName: actingUser?.name || '',
    });
  }

  return { ingredient, ...overview };
};

/**
 * Delete an ingredient and strip any recipe references cleanly.
 */
export const deleteIngredient = async (ingredientId) => {
  if (!mongoose.Types.ObjectId.isValid(ingredientId)) {
    throw new ApiError(400, 'Invalid ingredient ID format.');
  }

  const ingredient = await Ingredient.findByIdAndDelete(ingredientId);
  if (!ingredient) {
    throw new ApiError(404, 'Ingredient not found.');
  }

  await ProductRecipe.updateMany(
    { 'ingredients.ingredientId': ingredient._id },
    { $pull: { ingredients: { ingredientId: ingredient._id } } }
  );

  const overview = await emitAlertSnapshotIfAny();
  return { deletedId: String(ingredient._id), ...overview };
};

/**
 * Retrieve stock movement ledger for a single ingredient.
 */
export const getIngredientHistory = async (ingredientId) => {
  if (!mongoose.Types.ObjectId.isValid(ingredientId)) {
    throw new ApiError(400, 'Invalid ingredient ID format.');
  }
  const ingredient = await Ingredient.findById(ingredientId).lean();
  if (!ingredient) {
    throw new ApiError(404, 'Ingredient not found.');
  }
  return ingredient;
};

/**
 * Configure (save or clear) the component ingredients recipe (BOM) for a Snack Exchange product.
 */
export const saveProductRecipe = async (
  productId,
  { ingredients = [], notes = '' } = {},
  actingUser = null
) => {
  if (!mongoose.Types.ObjectId.isValid(productId)) {
    throw new ApiError(400, 'Invalid product ID format.');
  }

  const product = await Product.findById(productId);
  if (!product) {
    throw new ApiError(404, 'Product not found.');
  }

  if (!Array.isArray(ingredients)) {
    throw new ApiError(400, 'ingredients must be an array.');
  }

  // Merge duplicate ingredient IDs cleanly if submitted twice
  const merged = new Map();
  for (const row of ingredients) {
    if (!row?.ingredientId || !mongoose.Types.ObjectId.isValid(row.ingredientId)) {
      throw new ApiError(400, 'Each recipe row must reference a valid ingredient.');
    }
    const qty = roundQty(Number(row.quantityPerUnit));
    if (!Number.isFinite(qty) || qty <= 0) {
      throw new ApiError(400, 'Ingredient quantity per unit must be greater than 0.');
    }
    const reqUnit = INGREDIENT_UNITS.includes(row.unit) ? row.unit : null;
    if (!reqUnit) {
      throw new ApiError(400, `Unsupported unit "${row.unit}" in recipe.`);
    }

    const key = String(row.ingredientId);
    const prev = merged.get(key);
    if (prev) {
      prev.quantityPerUnit = roundQty(
        prev.quantityPerUnit + convertIngredientUnits(qty, reqUnit, prev.unit)
      );
      prev.isOptional = prev.isOptional && Boolean(row.isOptional);
    } else {
      merged.set(key, {
        ingredientId: key,
        quantityPerUnit: qty,
        unit: reqUnit,
        isOptional: Boolean(row.isOptional),
      });
    }
  }

  const normalizedIds = Array.from(merged.keys());
  const dbIngredients = normalizedIds.length
    ? await Ingredient.find({ _id: { $in: normalizedIds } }).lean()
    : [];
  const dbIngMap = new Map(dbIngredients.map((i) => [String(i._id), i]));

  const validatedLines = [];
  for (const line of merged.values()) {
    const dbIng = dbIngMap.get(line.ingredientId);
    if (!dbIng) {
      throw new ApiError(404, 'One or more selected ingredients no longer exist.');
    }
    if (!areUnitsCompatible(line.unit, dbIng.unit)) {
      throw new ApiError(
        400,
        `"${dbIng.name}" is stocked in "${dbIng.unit}", so recipe unit "${line.unit}" is incompatible.`
      );
    }
    validatedLines.push({
      ingredientId: dbIng._id,
      ingredientName: dbIng.name,
      quantityPerUnit: line.quantityPerUnit,
      unit: line.unit,
      isOptional: Boolean(line.isOptional),
    });
  }

  const recipe = await ProductRecipe.findOneAndUpdate(
    { productId: product._id },
    {
      $set: {
        productId: product._id,
        ingredients: validatedLines,
        notes: String(notes || '').trim(),
        updatedBy: actingUser?._id || null,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  const overview = await emitAlertSnapshotIfAny();
  return { recipe, ...overview };
};

/**
 * Sync products from Zoho POS and return updated Local Inventory overview ("copy of Zoho POS").
 */
export const copyZohoProductsToLocalInventory = async (actingUser = null) => {
  let syncSummary = null;
  try {
    const res = await syncProductsFromZoho(actingUser, { importNew: true });
    syncSummary = res.syncResult || null;
  } catch (err) {
    throw new ApiError(
      err.statusCode || 400,
      `Could not copy products from Zoho POS: ${err.message}`
    );
  }

  const overview = await emitAlertSnapshotIfAny();
  return {
    message: syncSummary
      ? `Copied Zoho POS catalog (${syncSummary.updated} synced, ${syncSummary.created} imported).`
      : 'Copied Zoho POS catalog into Local Inventory.',
    syncResult: syncSummary,
    ...overview,
  };
};

/**
 * Deduct required local ingredients when products are ordered (Snack Exchange order or Zoho POS sale).
 * Never blocks orders when ingredient stock runs out: clamps stock to 0 and alerts Shop Owner.
 */
/**
 * Validate that all non-soda items in an order have recipes configured and
 * sufficient ingredient stock in Inventory before deducting or creating the bill.
 */
export const validateLocalIngredientsForOrder = async (items = []) => {
  const nonSodaItems = (items || []).filter(
    (item) => item && !item.isSodaTank && Number(item.quantity || 0) > 0
  );
  if (nonSodaItems.length === 0) return;

  const productIds = [...new Set(nonSodaItems.map((i) => String(i.productId)).filter(Boolean))];
  const recipes = await ProductRecipe.find({
    productId: { $in: productIds },
  }).lean();
  const recipeMap = new Map(recipes.map((r) => [String(r.productId), r]));

  for (const item of nonSodaItems) {
    const recipe = recipeMap.get(String(item.productId));
    if (!recipe || !Array.isArray(recipe.ingredients) || recipe.ingredients.length === 0) {
      throw new ApiError(
        400,
        `Recipe not set for "${item.productName || 'this product'}". Add ingredients in Inventory and set its recipe before selling.`
      );
    }
  }

  const ingredientIds = [
    ...new Set(
      recipes.flatMap((r) => (r.ingredients || []).map((line) => String(line.ingredientId)))
    ),
  ];
  const dbIngredients = await Ingredient.find({ _id: { $in: ingredientIds } }).lean();
  const ingMap = new Map(dbIngredients.map((i) => [String(i._id), i]));

  const requiredMap = new Map();
  for (const item of nonSodaItems) {
    const recipe = recipeMap.get(String(item.productId));
    const unitsOrdered = Number(item.quantity || 0);

    for (const line of recipe.ingredients) {
      if (line.isOptional) continue;
      const ing = ingMap.get(String(line.ingredientId));
      if (!ing) {
        throw new ApiError(
          400,
          `Ingredient "${line.ingredientName || 'unknown'}" in "${item.productName || 'product'}" recipe is missing from Inventory.`
        );
      }
      const qtyInIngUnit = convertIngredientUnits(
        line.quantityPerUnit * unitsOrdered,
        line.unit,
        ing.unit
      );
      const ingKey = String(ing._id);
      const prev = requiredMap.get(ingKey);
      if (prev) {
        prev.requiredQty = roundQty(prev.requiredQty + qtyInIngUnit);
      } else {
        requiredMap.set(ingKey, { ingredient: ing, requiredQty: qtyInIngUnit });
      }
    }
  }

  for (const { ingredient, requiredQty } of requiredMap.values()) {
    if (isDateExpired(ingredient.expiryDate)) {
      throw new ApiError(
        400,
        `"${ingredient.name}" is expired. Remove it from Inventory before selling.`
      );
    }
    const available = roundQty(ingredient.currentStock || 0);
    if (available + 1e-6 < requiredQty) {
      throw new ApiError(
        400,
        `Insufficient "${ingredient.name}" in Inventory (available: ${available} ${ingredient.unit}, needed: ${requiredQty} ${ingredient.unit}).`
      );
    }
  }
};

export const deductLocalIngredientsForOrder = async (
  items = [],
  {
    orderId = null,
    billNumber = '',
    userId = null,
    source = 'snack_exchange_order',
    referenceId = '',
  } = {}
) => {
  if (!Array.isArray(items) || items.length === 0) return { deductions: [] };

  // Strict idempotency guard for Snack Exchange orders
  if (orderId) {
    const existingOrder = await Order.findById(orderId)
      .select('localIngredientsDeducted localIngredientDeductions')
      .lean();
    if (existingOrder?.localIngredientsDeducted) {
      return { deductions: existingOrder.localIngredientDeductions || [], skipped: true };
    }
  }

  const productIds = [...new Set(items.map((i) => String(i.productId)).filter(Boolean))];
  if (!productIds.length) return { deductions: [] };

  const recipes = await ProductRecipe.find({
    productId: { $in: productIds },
  }).lean();
  const recipeMap = new Map(recipes.map((r) => [String(r.productId), r]));
  if (recipeMap.size === 0) {
    return { deductions: [] };
  }

  const ingredientIds = [
    ...new Set(
      recipes.flatMap((r) => (r.ingredients || []).map((line) => String(line.ingredientId)))
    ),
  ];
  const dbIngredients = await Ingredient.find({ _id: { $in: ingredientIds } });
  const ingMap = new Map(dbIngredients.map((i) => [String(i._id), i]));

  // Aggregate total required quantity per ingredient in the ingredient's own stock unit
  const requiredMap = new Map();
  for (const orderItem of items) {
    const recipe = recipeMap.get(String(orderItem.productId));
    if (!recipe || !recipe.ingredients?.length) continue;

    const unitsOrdered = Number(orderItem.quantity || 0);
    if (unitsOrdered <= 0) continue;

    for (const line of recipe.ingredients) {
      const ing = ingMap.get(String(line.ingredientId));
      if (!ing) continue;
      if (line.isOptional && (Number(ing.currentStock || 0) <= 0 || isDateExpired(ing.expiryDate))) {
        continue;
      }

      const qtyInIngUnit = convertIngredientUnits(
        line.quantityPerUnit * unitsOrdered,
        line.unit,
        ing.unit
      );
      const ingKey = String(ing._id);
      const prev = requiredMap.get(ingKey);
      if (prev) {
        prev.requiredQty = roundQty(prev.requiredQty + qtyInIngUnit);
        prev.productNames.add(orderItem.productName || 'Product');
      } else {
        requiredMap.set(ingKey, {
          ingredient: ing,
          requiredQty: qtyInIngUnit,
          productId: orderItem.productId,
          productNames: new Set([orderItem.productName || 'Product']),
        });
      }
    }
  }

  if (requiredMap.size === 0) return { deductions: [] };

  const eventType = source === 'zoho_pos_sale' ? 'ZOHO_SALE_DEDUCT' : 'ORDER_DEDUCT';
  const deductions = [];
  const triggeredAlerts = [];

  for (const entry of requiredMap.values()) {
    const ing = entry.ingredient;
    const previousStock = ing.currentStock;
    const deducted = roundQty(Math.min(previousStock, entry.requiredQty));
    const newStock = roundQty(Math.max(0, previousStock - entry.requiredQty));
    const shortfall = roundQty(Math.max(0, entry.requiredQty - previousStock));
    const productsLabel = Array.from(entry.productNames).join(', ');

    ing.currentStock = newStock;
    ing.history.push({
      type: eventType,
      quantityChange: -deducted,
      previousStock,
      newStock,
      shortfallQty: shortfall,
      note:
        shortfall > 0
          ? `${billNumber || referenceId || 'Order'} (${productsLabel}): needed ${entry.requiredQty} ${ing.unit}, short by ${shortfall} ${ing.unit}`
          : `${billNumber || referenceId || 'Order'} (${productsLabel}): used ${deducted} ${ing.unit}`,
      productId: entry.productId || null,
      productName: productsLabel,
      orderId: orderId || null,
      referenceId: referenceId || (orderId ? `order:${orderId}` : ''),
      performedBy: userId || null,
    });
    if (ing.history.length > 100) {
      ing.history = ing.history.slice(-100);
    }
    await ing.save();

    if (deducted > 0) {
      deductions.push({
        ingredientId: ing._id,
        ingredientName: ing.name,
        quantityDeducted: deducted,
        unit: ing.unit,
      });
    }

    const status = getIngredientStockStatus(ing);
    if (status !== 'in_stock' || shortfall > 0) {
      triggeredAlerts.push(`${ing.name} (${newStock} ${ing.unit} left)`);
    }
  }

  if (orderId) {
    await Order.findByIdAndUpdate(orderId, {
      $set: {
        localIngredientsDeducted: true,
        localIngredientDeductions: deductions,
      },
    });
  }

  const alertHeadline = triggeredAlerts.length
    ? `Local Inventory Alert (${billNumber || 'Order'}): ${triggeredAlerts.join(', ')}!`
    : '';
  await emitAlertSnapshotIfAny(alertHeadline);

  return { deductions };
};

/**
 * Restore previously deducted local ingredients when an order is cancelled.
 */
export const restoreLocalIngredientsForOrder = async (
  orderId,
  { userId = null, reason = 'Order cancelled' } = {}
) => {
  if (!orderId) return { restored: 0 };

  const order = await Order.findById(orderId);
  if (!order || !order.localIngredientsDeducted || !order.localIngredientDeductions?.length) {
    return { restored: 0 };
  }

  let restored = 0;
  for (const item of order.localIngredientDeductions) {
    const ing = await Ingredient.findById(item.ingredientId);
    if (!ing) continue;

    const addBack = convertIngredientUnits(item.quantityDeducted, item.unit || ing.unit, ing.unit);
    if (addBack <= 0) continue;

    const previousStock = ing.currentStock;
    const newStock = roundQty(previousStock + addBack);
    ing.currentStock = newStock;
    ing.history.push({
      type: 'ORDER_RESTORE',
      quantityChange: addBack,
      previousStock,
      newStock,
      note: `${order.billNumber}: ${reason}`,
      orderId: order._id,
      referenceId: `order_cancel:${order._id}`,
      performedBy: userId || null,
    });
    if (ing.history.length > 100) {
      ing.history = ing.history.slice(-100);
    }
    await ing.save();
    restored += 1;
  }

  order.localIngredientsDeducted = false;
  order.localIngredientDeductions = [];
  await order.save();

  await emitAlertSnapshotIfAny();
  return { restored };
};

export const listPurchaseCosts = async () => {
  const entries = await PurchaseEntry.find({}).sort({ createdAt: -1 }).limit(300).lean();
  let totalSpend = 0;
  let ingredientSpend = 0;
  let productSpend = 0;

  for (const e of entries) {
    const cost = Number(e.purchaseCost || 0);
    totalSpend += cost;
    if (e.itemType === 'ingredient') ingredientSpend += cost;
    if (e.itemType === 'product') productSpend += cost;
  }

  return {
    entries,
    totalSpend: Math.round(totalSpend * 100) / 100,
    ingredientSpend: Math.round(ingredientSpend * 100) / 100,
    productSpend: Math.round(productSpend * 100) / 100,
    count: entries.length,
  };
};

export const deletePurchaseCostEntry = async (entryId) => {
  if (!mongoose.Types.ObjectId.isValid(entryId)) {
    throw new ApiError(400, 'Invalid purchase entry ID.');
  }
  await PurchaseEntry.findByIdAndDelete(entryId);
  return listPurchaseCosts();
};

export const clearPurchaseCostEntries = async () => {
  await PurchaseEntry.deleteMany({});
  return listPurchaseCosts();
};
