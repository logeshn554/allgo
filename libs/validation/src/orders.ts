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
  offerCode: z.string().trim().max(64).optional(),
  expectedTotalAmount: z.number().nonnegative().optional(),
  notes: z.string().trim().max(500).optional(),
  idempotencyKey: z.string().trim().min(8).max(128),
});

export const updateCartItemSchema = z.object({
  quantity: z.number().int().min(1).max(50),
  notes: z.string().trim().max(300).optional(),
});

export const createRefundSchema = z.object({
  amount: z.number().positive(),
  reason: z.string().trim().min(3).max(500),
});

export const paymentWebhookSchema = z.object({
  event: z.string().trim().min(1).max(120),
  providerTransactionId: z.string().trim().min(1).max(200),
  status: z.enum(['pending', 'authorized', 'captured', 'failed', 'refunded']),
  orderId: z.string().uuid().optional(),
  amount: z.number().positive().optional(),
  rawPayload: z.record(z.string(), z.unknown()).optional(),
});

export const createReviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().max(1000).optional(),
});

export const createBundleOrderSchema = z.object({
  stores: z
    .array(
      z.object({
        storeId: z.string().uuid(),
        orderType: z.enum([
          ORDER_TYPES.FOOD,
          ORDER_TYPES.GROCERY,
          ORDER_TYPES.PRODUCT,
          ORDER_TYPES.HOME_FOOD,
        ]),
      }),
    )
    .min(2)
    .max(3),
  addressId: z.string().uuid(),
  paymentMethod: z.enum(['online', 'cod', 'wallet']).default('online'),
  offerCode: z.string().trim().min(1).max(64).optional(),
  expectedTotalAmount: z.number().nonnegative().optional(),
  notes: z.string().trim().max(500).optional(),
  idempotencyKey: z.string().trim().min(8).max(128),
});

export const quoteBundleOrderSchema = z.object({
  stores: createBundleOrderSchema.shape.stores,
  addressId: z.string().uuid(),
  offerCode: z.string().trim().min(1).max(64).optional(),
});
