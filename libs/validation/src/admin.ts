import { z } from 'zod';

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(120).optional(),
});

export const processPayoutSchema = z.object({
  status: z.enum(['processing', 'paid', 'failed']),
  referenceNumber: z.string().trim().max(120).optional(),
});
