import { z } from 'zod';

const priceNumber = z.coerce
  .number({ invalid_type_error: 'Price must be a valid number' })
  .finite('Price must be a valid number')
  .min(1, 'Price must be at least ₹1');

export const createProductSchema = z
  .object({
    name: z
      .string({ required_error: 'Product name is required' })
      .trim()
      .min(2, 'Product name must be at least 2 characters')
      .max(60, 'Product name cannot exceed 60 characters'),
    description: z
      .string({ required_error: 'Description is required' })
      .trim()
      .min(5, 'Description must be at least 5 characters')
      .max(500, 'Description cannot exceed 500 characters'),
    image: z.string().trim().max(500000).optional().default(''),
    category: z
      .string()
      .trim()
      .min(2, 'Category must be at least 2 characters')
      .max(50, 'Category cannot exceed 50 characters')
      .optional()
      .default('Fresh Beverages'),
    minPrice: priceNumber.optional().default(25),
    maxPrice: priceNumber.optional().default(35),
    currentPrice: priceNumber.optional(),
    sku: z.string().trim().max(80, 'SKU cannot exceed 80 characters').optional(),
    status: z.enum(['active', 'inactive']).optional().default('active'),
  })
  .superRefine((data, ctx) => {
    if (data.maxPrice < data.minPrice) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['maxPrice'],
        message: 'Maximum price must be greater than or equal to minimum price',
      });
    }

    const effectiveCurrent = data.currentPrice ?? data.minPrice;
    if (effectiveCurrent < data.minPrice || effectiveCurrent > data.maxPrice) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['currentPrice'],
        message: 'Current price must be within minimum and maximum price bounds',
      });
    }
  });

export const updateProductSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Product name must be at least 2 characters')
      .max(60, 'Product name cannot exceed 60 characters')
      .optional(),
    description: z
      .string()
      .trim()
      .min(5, 'Description must be at least 5 characters')
      .max(500, 'Description cannot exceed 500 characters')
      .optional(),
    image: z.string().trim().max(500000).optional(),
    category: z
      .string()
      .trim()
      .min(2, 'Category must be at least 2 characters')
      .max(50, 'Category cannot exceed 50 characters')
      .optional(),
    minPrice: priceNumber.optional(),
    maxPrice: priceNumber.optional(),
    currentPrice: priceNumber.optional(),
    sku: z.string().trim().max(80, 'SKU cannot exceed 80 characters').optional(),
    status: z.enum(['active', 'inactive']).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided to update a product',
  });

export const uploadProductImageSchema = z.object({
  dataUrl: z
    .string({ required_error: 'Image data is required' })
    .trim()
    .min(20, 'Invalid image payload'),
  fileName: z.string().trim().max(150).optional().default('product-image'),
});
