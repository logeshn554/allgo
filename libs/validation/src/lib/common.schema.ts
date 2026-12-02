import {
  DEFAULT_PAGE,
  DEFAULT_PAGE_SIZE,
  MAX_PAGE_SIZE,
  SUPPORTED_CURRENCIES,
  SUPPORTED_LOCALES,
} from '@org/constants';
import { z } from 'zod';

export const uuidSchema = z.string().uuid('Invalid UUID');
export const emailSchema = z.string().trim().toLowerCase().email('Invalid email address');
export const phoneSchema = z
  .string()
  .trim()
  .regex(/^\+?[1-9]\d{6,14}$/, 'Invalid phone number');

export const moneyCentsSchema = z.number().int().nonnegative();
export const positiveQuantitySchema = z.number().int().positive().max(999);

export const localeSchema = z.enum(SUPPORTED_LOCALES);
export const currencySchema = z.enum(SUPPORTED_CURRENCIES);
export const sortOrderSchema = z.enum(['asc', 'desc']);

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(DEFAULT_PAGE),
  limit: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(DEFAULT_PAGE_SIZE),
  sortBy: z.string().trim().min(1).optional(),
  sortOrder: sortOrderSchema.default('desc'),
});

export type PaginationQueryInput = z.infer<typeof paginationQuerySchema>;
