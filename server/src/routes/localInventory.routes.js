import { Router } from 'express';
import { z } from 'zod';
import {
  copyFromZoho,
  createIngredient,
  deleteIngredient,
  getIngredientHistory,
  getLocalInventoryOverview,
  saveProductRecipe,
  updateIngredient,
} from '../controllers/localInventory.controller.js';
import {
  authenticate,
  authorizeRoles,
  requirePrimaryOwner,
} from '../middleware/auth.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';
import { INGREDIENT_UNITS } from '../models/Ingredient.js';

const router = Router();

const unitEnum = z.enum(INGREDIENT_UNITS);

const createIngredientSchema = z.object({
  name: z.string({ required_error: 'Ingredient name is required' }).trim().min(1).max(80),
  unit: unitEnum.optional().default('g'),
  currentStock: z.number().min(0).optional().default(0),
  lowStockThreshold: z.number().min(0).optional().default(100),
  notes: z.string().trim().max(250).optional().default(''),
});

const updateIngredientSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  unit: unitEnum.optional(),
  currentStock: z.number().min(0).optional(),
  restockAmount: z.number().positive().optional(),
  adjustAmount: z.number().refine((v) => v !== 0, 'Adjustment cannot be 0').optional(),
  lowStockThreshold: z.number().min(0).optional(),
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
      })
    )
    .default([]),
});

router.use(authenticate, authorizeRoles('owner', 'admin'));

router.get('/', getLocalInventoryOverview);
router.post('/copy-from-zoho', requirePrimaryOwner, copyFromZoho);
router.post('/ingredients', requirePrimaryOwner, validateBody(createIngredientSchema), createIngredient);
router.get('/ingredients/:ingredientId/history', getIngredientHistory);
router.patch(
  '/ingredients/:ingredientId',
  requirePrimaryOwner,
  validateBody(updateIngredientSchema),
  updateIngredient
);
router.delete('/ingredients/:ingredientId', requirePrimaryOwner, deleteIngredient);
router.put(
  '/products/:productId/recipe',
  requirePrimaryOwner,
  validateBody(recipeSchema),
  saveProductRecipe
);

export default router;
