import { z } from 'zod';

export const rideEstimateSchema = z.object({
  pickupLatitude: z.number().min(-90).max(90),
  pickupLongitude: z.number().min(-180).max(180),
  dropoffLatitude: z.number().min(-90).max(90),
  dropoffLongitude: z.number().min(-180).max(180),
});

export const rideRequestSchema = rideEstimateSchema.extend({
  categoryId: z.string().uuid(),
  pickupAddress: z.string().trim().min(3).max(300),
  dropoffAddress: z.string().trim().min(3).max(300),
  paymentMethod: z.enum(['online', 'cash', 'wallet']).default('cash'),
  idempotencyKey: z.string().trim().min(8).max(128),
});

export const startRideTripSchema = z.object({
  startPin: z.string().trim().length(4),
});

export const completeRideTripSchema = z.object({
  actualDistanceKm: z.number().nonnegative().optional(),
  actualDurationMin: z.number().nonnegative().optional(),
  waitingMinutes: z.number().nonnegative().optional(),
});

export const rideHandoffRequestSchema = z.object({
  deliveryJobId: z.string().uuid(),
  categoryId: z.string().uuid(),
  dropoffAddress: z.string().trim().min(3).max(300),
  dropoffLatitude: z.number().min(-90).max(90),
  dropoffLongitude: z.number().min(-180).max(180),
  paymentMethod: z.enum(['online', 'cash', 'wallet']).default('cash'),
  idempotencyKey: z.string().trim().min(8).max(128),
});

export const rideHandoffRespondSchema = z.object({
  accept: z.boolean(),
});
