import { ROLES } from '@org/constants';
import { z } from 'zod';
import { emailSchema, phoneSchema } from './common.schema';

const publicSignupRoles = [ROLES.CUSTOMER, ROLES.MERCHANT, ROLES.DRIVER] as const;

export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password must be at most 128 characters');

export const registerSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  name: z.string().trim().min(2).max(100),
  phone: phoneSchema.optional(),
  role: z.enum(publicSignupRoles).default(ROLES.CUSTOMER),
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Password is required'),
});

export const refreshTokenSchema = z.object({
  refreshToken: z.string().min(1, 'Refresh token is required'),
});

export const forgotPasswordSchema = z.object({
  email: emailSchema,
});

export const resetPasswordSchema = z.object({
  token: z.string().min(1, 'Reset token is required'),
  newPassword: passwordSchema,
});

export const sendOtpSchema = z.object({
  target: z.string().trim().min(4, 'Phone or email is required'),
  channel: z.enum(['phone', 'email']).default('phone'),
  appId: z.string().trim().optional(),
});

export const verifyOtpSchema = z.object({
  target: z.string().trim().min(4, 'Phone or email is required'),
  channel: z.enum(['phone', 'email']).default('phone'),
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'OTP must be a 6-digit code'),
  name: z.string().trim().min(2).max(100).optional(),
  appId: z.string().trim().optional(),
  deviceId: z.string().trim().optional(),
});

export const lookupIdentifierSchema = z.object({
  identifier: z.string().trim().min(4, 'Mobile number or email is required'),
  appId: z.string().trim().optional(),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type RefreshTokenInput = z.infer<typeof refreshTokenSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
export type SendOtpInput = z.infer<typeof sendOtpSchema>;
export type VerifyOtpInput = z.infer<typeof verifyOtpSchema>;
export type LookupIdentifierInput = z.infer<typeof lookupIdentifierSchema>;
