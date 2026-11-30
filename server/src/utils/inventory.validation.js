import { z } from 'zod';

const positiveInt = z.coerce
  .number({ invalid_type_error: 'Quantity must be a number' })
  .int('Quantity must be a whole number')
  .min(1, 'Quantity must be at least 1');

const nonNegativeInt = z.coerce
  .number({ invalid_type_error: 'Value must be a number' })
  .int('Value must be a whole number')
  .min(0, 'Value cannot be negative');

export const stockInSchema = z.object({
  productId: z
    .string({ required_error: 'Product ID is required' })
    .trim()
    .min(1, 'Product ID is required'),
  quantity: positiveInt,
  type: z.enum(['INITIAL_STOCK', 'STOCK_IN']).optional().default('STOCK_IN'),
  reason: z.string().trim().max(250).optional().default('Incoming stock replenishment'),
});

export const updateInventorySchema = z
  .object({
    action: z.enum(['damaged', 'expired', 'adjust', 'threshold']).optional(),
    quantity: positiveInt.optional(),
    availableStock: nonNegativeInt.optional(),
    lowStockThreshold: nonNegativeInt.optional(),
    reason: z.string().trim().max(250).optional().default(''),
  })
  .superRefine((data, ctx) => {
    if (!data.action && data.lowStockThreshold === undefined && data.availableStock === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Provide an inventory action, availableStock, or lowStockThreshold update',
      });
    }

    if ((data.action === 'damaged' || data.action === 'expired') && !data.quantity) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['quantity'],
        message: 'Quantity is required when recording damaged or expired stock',
      });
    }

    if (data.action === 'adjust' && data.availableStock === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['availableStock'],
        message: 'availableStock is required for manual inventory adjustment',
      });
    }
  });
