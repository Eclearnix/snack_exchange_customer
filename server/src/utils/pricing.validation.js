import { z } from 'zod';

const positiveNumber = z.coerce
  .number({ invalid_type_error: 'Must be a valid number' })
  .finite()
  .min(0.5, 'Must be at least 0.5');

const priceNumber = z.coerce
  .number({ invalid_type_error: 'Price must be a valid number' })
  .finite()
  .min(1, 'Price must be at least ₹1');

const nonNegativeInt = z.coerce
  .number({ invalid_type_error: 'Must be a valid whole number' })
  .int('Must be a whole number')
  .min(0, 'Cannot be negative');

const positiveInt = z.coerce
  .number({ invalid_type_error: 'Must be a valid whole number' })
  .int('Must be a whole number')
  .min(1, 'Must be at least 1');

export const updatePriceConfigSchema = z
  .object({
    initialPrice: priceNumber.optional(),
    minPrice: priceNumber.optional(),
    maxPrice: priceNumber.optional(),
    increaseAmount: positiveNumber.optional(),
    decreaseAmount: positiveNumber.optional(),
    evaluationWindowMinutes: positiveInt.optional(),
    salesThreshold: positiveInt.optional(),
    lowDemandThreshold: nonNegativeInt.optional(),
    lowStockThreshold: nonNegativeInt.optional(),
    autoPriceBreak: z.boolean().optional(),
    autoBreakOnMax: z.boolean().optional(),
    manualPriceBreak: z.boolean().optional(),
    priceBreakTarget: priceNumber.optional(),
    cooldownMinutes: nonNegativeInt.optional(),
    continuousPurchaseEnabled: z.boolean().optional(),
    continuousPurchaseAmount: z.union([positiveNumber, z.null()]).optional(),
    continuousPurchaseOrderCount: positiveInt.optional(),
    continuousPurchaseWindowMinutes: positiveInt.optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one pricing configuration field to update',
  });

export const manualPriceAdjustSchema = z.object({
  direction: z.enum(['increase', 'decrease'], {
    required_error: 'Direction must be increase or decrease',
  }),
  amount: positiveNumber.optional(),
  reason: z.string().trim().max(250).optional().default(''),
});

export const manualPriceBreakSchema = z.object({
  targetPrice: priceNumber,
  reason: z.string().trim().max(250).optional().default(''),
});

export const evaluateDemandSchema = z.object({
  simulatedPurchases: nonNegativeInt.optional(),
  simulatedBottles: nonNegativeInt.optional(),
  ignoreCooldown: z.boolean().optional().default(false),
});
