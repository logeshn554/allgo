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

export const createCatalogCategorySchema = z.object({
  storeId: z.string().uuid(),
  parentId: z.string().uuid().optional(),
  name: z.string().trim().min(2).max(120),
  categoryType: z.enum(['food', 'grocery', 'product', 'home_food', 'general']).default('general'),
  sortOrder: z.number().int().min(0).default(0),
  isActive: z.boolean().default(true),
});

export const updateCatalogItemSchema = z.object({
  categoryId: z.string().uuid().nullable().optional(),
  name: z.string().trim().min(2).max(160).optional(),
  description: z.string().trim().max(1500).nullable().optional(),
  basePrice: z.number().nonnegative().optional(),
  compareAtPrice: z.number().nonnegative().nullable().optional(),
  sku: z.string().trim().max(64).nullable().optional(),
  isAvailable: z.boolean().optional(),
  isFeatured: z.boolean().optional(),
});

export const createProductVariantSchema = z.object({
  name: z.string().trim().min(1).max(120),
  sku: z.string().trim().max(64).optional(),
  price: z.number().nonnegative(),
  attributes: z.record(z.string(), z.string()).default({}),
  isAvailable: z.boolean().default(true),
  stockQuantity: z.number().int().min(0).optional(),
});

export const addProductImageSchema = z.object({
  url: z.string().trim().url().max(2048),
  altText: z.string().trim().max(255).optional(),
  sortOrder: z.number().int().min(0).default(0),
});

export const createMenuSchema = z.object({
  storeId: z.string().uuid(),
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(500).optional(),
  isActive: z.boolean().default(true),
  items: z
    .array(
      z.object({
        catalogItemId: z.string().uuid(),
        sectionName: z.string().trim().min(1).max(80).default('Main'),
        sortOrder: z.number().int().min(0).default(0),
      }),
    )
    .optional(),
});

export const createOfferSchema = z.object({
  storeId: z.string().uuid(),
  title: z.string().trim().min(2).max(160),
  code: z.string().trim().min(2).max(64).optional(),
  discountType: z.enum(['percentage', 'flat']),
  discountValue: z.number().positive(),
  minOrderAmount: z.number().nonnegative().optional(),
  maxRedemptions: z.number().int().positive().optional(),
  maxRedemptionsPerCustomer: z.number().int().positive().optional(),
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime(),
  isActive: z.boolean().default(true),
});

export const createPromotionSchema = z.object({
  storeId: z.string().uuid(),
  headline: z.string().trim().min(2).max(160),
  body: z.string().trim().min(2).max(1000),
  bannerImageUrl: z.string().trim().url().max(2048).optional(),
  isActive: z.boolean().default(true),
});
