import { createOrderSchema, orderFilterSchema, updateOrderStatusSchema } from '@org/validation';
import { createZodDto } from 'nestjs-zod';

export class CreateOrderDto extends createZodDto(createOrderSchema) {}
export class UpdateOrderStatusDto extends createZodDto(updateOrderStatusSchema) {}
export class OrderFilterDto extends createZodDto(orderFilterSchema) {}
