import { createProductSchema, productFilterSchema, updateProductSchema } from '@org/validation';
import { createZodDto } from 'nestjs-zod';

export class CreateProductDto extends createZodDto(createProductSchema) {}
export class UpdateProductDto extends createZodDto(updateProductSchema) {}
export class ProductFilterDto extends createZodDto(productFilterSchema) {}
