import { z } from 'zod';
import { moneyCentsSchema, paginationQuerySchema, uuidSchema } from './common.schema';

export const createProductSchema = z.object({
  merchantId: uuidSchema,
  name: z.string().trim().min(2).max(140),
  description: z.string().trim().max(2000).optional(),
  priceCents: moneyCentsSchema,
  isAvailable: z.boolean().default(true),
});

export const updateProductSchema = createProductSchema.omit({ merchantId: true }).partial();

export const productFilterSchema = paginationQuerySchema.extend({
  merchantId: uuidSchema.optional(),
  search: z.string().trim().min(1).max(100).optional(),
  isAvailable: z.coerce.boolean().optional(),
});

export type CreateProductInput = z.infer<typeof createProductSchema>;
export type UpdateProductInput = z.infer<typeof updateProductSchema>;
export type ProductFilterInput = z.infer<typeof productFilterSchema>;
