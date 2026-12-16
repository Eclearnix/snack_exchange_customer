import { z } from 'zod';

const orderItemInputSchema = z.object({
  productId: z
    .string({ required_error: 'Product ID is required' })
    .trim()
    .min(1, 'Product ID is required'),
  quantity: z.coerce
    .number({ invalid_type_error: 'Quantity must be a number' })
    .int('Quantity must be a whole number')
    .min(1, 'Quantity must be at least 1')
    .max(50, 'Maximum 50 bottles per item per order'),
  expectedUnitPrice: z.coerce.number().finite().positive().optional(),
  sodaVariant: z.enum(['regular', 'add_on', 'reorder']).optional().default('regular'),
});

export const createOrderSchema = z.object({
  items: z
    .array(orderItemInputSchema, { required_error: 'Cart items are required' })
    .min(1, 'Your cart is empty. Add at least one item.'),
  paymentMethod: z.enum(['counter_cash', 'upi', 'card']).optional().default('counter_cash'),
  fulfillmentMode: z.enum(['walk_in', 'online_delivery']).optional().default('walk_in'),
  customerName: z.string().trim().max(100).optional().default(''),
  customerPhone: z.string().trim().max(30).optional().default(''),
  discountAmount: z.coerce.number().min(0).optional().default(0),
  notes: z.string().trim().max(200).optional().default(''),
});

export const cancelOrderSchema = z.object({
  reason: z.string().trim().max(200).optional().default('Cancelled by customer'),
});

export const updateOrderStatusSchema = z.object({
  orderStatus: z.enum(['confirmed', 'ready_for_collection', 'completed', 'cancelled'], {
    required_error: 'Valid orderStatus is required',
  }),
  paymentMethod: z.enum(['counter_cash', 'counter_upi']).optional().default('counter_cash'),
  reason: z.string().trim().max(200).optional().default(''),
});
