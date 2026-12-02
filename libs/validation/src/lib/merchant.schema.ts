import { z } from 'zod';

export const createMerchantSchema = z.object({
  name: z.string().trim().min(2).max(120),
  address: z.string().trim().min(5).max(300),
  isOpen: z.boolean().default(false),
});

export const updateMerchantSchema = createMerchantSchema.partial();

export type CreateMerchantInput = z.infer<typeof createMerchantSchema>;
export type UpdateMerchantInput = z.infer<typeof updateMerchantSchema>;
