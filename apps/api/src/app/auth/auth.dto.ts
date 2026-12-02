import {
  loginSchema,
  lookupIdentifierSchema,
  refreshTokenSchema,
  registerSchema,
  sendOtpSchema,
  verifyOtpSchema,
} from '@org/validation';
import { createZodDto } from 'nestjs-zod';

export class LookupIdentifierDto extends createZodDto(lookupIdentifierSchema) {}
export class RegisterDto extends createZodDto(registerSchema) {}
export class LoginDto extends createZodDto(loginSchema) {}
export class RefreshTokenDto extends createZodDto(refreshTokenSchema) {}
export class SendOtpDto extends createZodDto(sendOtpSchema) {}
export class VerifyOtpDto extends createZodDto(verifyOtpSchema) {}
