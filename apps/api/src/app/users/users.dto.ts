import { paginationQuerySchema, updateProfileSchema } from '@org/validation';
import { createZodDto } from 'nestjs-zod';

export class UpdateProfileDto extends createZodDto(updateProfileSchema) {}
export class UsersPaginationDto extends createZodDto(paginationQuerySchema) {}
