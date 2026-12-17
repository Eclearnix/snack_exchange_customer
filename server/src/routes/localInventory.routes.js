import { Router } from 'express';
import { z } from 'zod';
import {
  clearPurchaseCosts,
  copyFromZoho,
  createIngredient,
  deleteIngredient,
  deletePurchaseCost,
  getIngredientHistory,
  getLocalInventoryOverview,
  getPurchaseCosts,
  saveProductRecipe,
  updateIngredient,
} from '../controllers/localInventory.controller.js';
import {
  authenticate,
  authorizeRoles,
  requirePrimaryOwner,
} from '../middleware/auth.middleware.js';
import { ApiError } from '../utils/ApiError.js';
import { validateBody } from '../middleware/validate.middleware.js';
import { INGREDIENT_UNITS } from '../models/Ingredient.js';

const router = Router();

const unitEnum = z.enum(INGREDIENT_UNITS);

const createIngredientSchema = z.object({
  name: z.string({ required_error: 'Ingredient name is required' }).trim().min(1).max(80),
  unit: unitEnum.optional().default('g'),
  currentStock: z.number().min(0).optional().default(0),
  lowStockThreshold: z.number().min(0).optional().default(100),
  purchaseCost: z.coerce.number().min(0).optional().default(0),
  expiryDate: z.string().trim().nullable().optional(),
  notes: z.string().trim().max(250).optional().default(''),
});

const updateIngredientSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  unit: unitEnum.optional(),
  currentStock: z.number().min(0).optional(),
  restockAmount: z.number().positive().optional(),
  adjustAmount: z.number().refine((v) => v !== 0, 'Adjustment cannot be 0').optional(),
  lowStockThreshold: z.number().min(0).optional(),
  purchaseCost: z.coerce.number().min(0).optional(),
  expiryDate: z.string().trim().nullable().optional(),
  notes: z.string().trim().max(250).optional(),
  note: z.string().trim().max(250).optional(),
});

const recipeSchema = z.object({
  notes: z.string().trim().max(300).optional().default(''),
  ingredients: z
    .array(
      z.object({
        ingredientId: z.string().trim().min(1),
        quantityPerUnit: z.number().positive(),
        unit: unitEnum,
        isOptional: z.boolean().optional().default(false),
      })
    )
    .default([]),
});

const requirePosEditor = (req, _res, next) => {
  if (req.user?.role === 'customer' || req.user?.role === 'admin' || req.user?.isPrimaryOwner) {
    return next();
  }
  return next(new ApiError(403, 'View-only owner helpers cannot modify ingredients or recipes.'));
};

router.use(authenticate, authorizeRoles('customer', 'owner', 'admin'));

router.get('/', getLocalInventoryOverview);
router.get('/purchase-costs', getPurchaseCosts);
router.delete('/purchase-costs/:entryId', requirePrimaryOwner, deletePurchaseCost);
router.delete('/purchase-costs', requirePrimaryOwner, clearPurchaseCosts);
router.post('/copy-from-zoho', requirePrimaryOwner, copyFromZoho);
router.post('/ingredients', requirePosEditor, validateBody(createIngredientSchema), createIngredient);
router.get('/ingredients/:ingredientId/history', getIngredientHistory);
router.patch(
  '/ingredients/:ingredientId',
  requirePosEditor,
  validateBody(updateIngredientSchema),
  updateIngredient
);
router.delete('/ingredients/:ingredientId', requirePosEditor, deleteIngredient);
router.put(
  '/products/:productId/recipe',
  requirePosEditor,
  validateBody(recipeSchema),
  saveProductRecipe
);

export default router;
