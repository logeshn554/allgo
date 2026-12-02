import { ORDER_STATUS_LIST } from '@org/constants';
import { z } from 'zod';
import { paginationQuerySchema, positiveQuantitySchema, uuidSchema } from './common.schema';

export const orderItemInputSchema = z.object({
  productId: uuidSchema,
  quantity: positiveQuantitySchema,
});

export const createOrderSchema = z.object({
  merchantId: uuidSchema,
  deliveryAddress: z.string().trim().min(5).max(300),
  items: z.array(orderItemInputSchema).min(1, 'Order must contain at least one item').max(100),
});

export const updateOrderStatusSchema = z.object({
  status: z.enum(ORDER_STATUS_LIST),
  driverId: uuidSchema.optional(),
});

export const orderFilterSchema = paginationQuerySchema.extend({
  merchantId: uuidSchema.optional(),
  customerId: uuidSchema.optional(),
  driverId: uuidSchema.optional(),
  status: z.enum(ORDER_STATUS_LIST).optional(),
});

export type OrderItemInput = z.infer<typeof orderItemInputSchema>;
export type CreateOrderInput = z.infer<typeof createOrderSchema>;
export type UpdateOrderStatusInput = z.infer<typeof updateOrderStatusSchema>;
export type OrderFilterInput = z.infer<typeof orderFilterSchema>;
