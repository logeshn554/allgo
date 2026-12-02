import { createMerchantSchema, paginationQuerySchema, updateMerchantSchema } from '@org/validation';
import { createZodDto } from 'nestjs-zod';

export class CreateMerchantDto extends createZodDto(createMerchantSchema) {}
export class UpdateMerchantDto extends createZodDto(updateMerchantSchema) {}
export class ListMerchantsQueryDto extends createZodDto(paginationQuerySchema) {}
