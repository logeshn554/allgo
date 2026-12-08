import { z } from 'zod';

export const createCatalogItemSchema = z.object({
  storeId: z.string().uuid(),
  categoryId: z.string().uuid().optional(),
  name: z.string().trim().min(2).max(160),
  description: z.string().trim().max(1500).optional(),
  itemType: z.enum(['food', 'grocery', 'product', 'home_food']),
  basePrice: z.number().nonnegative(),
  sku: z.string().trim().max(64).optional(),
  stockQuantity: z.number().int().min(0).default(100),
  preparationTimeMinutes: z.number().int().min(1).max(240).optional(),
  ingredients: z.array(z.string().trim().max(80)).optional(),
  allergens: z.array(z.string().trim().max(80)).optional(),
  isVegetarian: z.boolean().optional(),
});
