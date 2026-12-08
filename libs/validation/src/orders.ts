import { z } from 'zod';
import { ORDER_TYPES } from '@org/constants';

export const addToCartSchema = z.object({
  storeId: z.string().uuid(),
  catalogItemId: z.string().uuid(),
  variantId: z.string().uuid().optional(),
  quantity: z.number().int().min(1).max(50),
  notes: z.string().trim().max(300).optional(),
});

export const createOrderSchema = z.object({
  storeId: z.string().uuid(),
  addressId: z.string().uuid(),
  orderType: z.enum([
    ORDER_TYPES.FOOD,
    ORDER_TYPES.GROCERY,
    ORDER_TYPES.PRODUCT,
    ORDER_TYPES.HOME_FOOD,
  ]),
  paymentMethod: z.enum(['online', 'cod', 'wallet']).default('online'),
  notes: z.string().trim().max(500).optional(),
  idempotencyKey: z.string().trim().min(8).max(128),
});
