import { z } from 'zod';
import { APP_IDS, PLATFORM_ROLES } from '@org/constants';

export const phoneNumberSchema = z
  .string()
  .trim()
  .regex(/^\+?[1-9]\d{7,14}$/, 'Invalid phone number (use E.164 format)');

export const sendOtpSchema = z.object({
  phoneNumber: phoneNumberSchema,
  appId: z.enum([APP_IDS.ADMIN, APP_IDS.CUSTOMER, APP_IDS.MERCHANT, APP_IDS.DRIVER]),
});

export const verifyOtpSchema = z.object({
  phoneNumber: phoneNumberSchema,
  code: z
    .string()
    .trim()
    .regex(/^\d{4,8}$/, 'OTP code must be 4-8 digits'),
  appId: z.enum([APP_IDS.ADMIN, APP_IDS.CUSTOMER, APP_IDS.MERCHANT, APP_IDS.DRIVER]),
});

export const adminEmailLoginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(8).max(128),
});

export const adminInviteSchema = z.object({
  email: z.string().trim().email(),
  name: z.string().trim().min(2).max(120),
  phoneNumber: phoneNumberSchema.optional(),
  role: z.enum([
    PLATFORM_ROLES.SUPER_ADMIN,
    PLATFORM_ROLES.ADMIN,
    PLATFORM_ROLES.OPERATIONS_MANAGER,
    PLATFORM_ROLES.SUPPORT_MANAGER,
    PLATFORM_ROLES.FINANCE_MANAGER,
    PLATFORM_ROLES.VERIFICATION_MANAGER,
    PLATFORM_ROLES.CONTENT_MODERATOR,
  ]),
  department: z.string().trim().max(80).optional(),
});

export const acceptInvitationSchema = z.object({
  token: z.string().trim().min(8).max(256),
});

export const customerOnboardingSchema = z.object({
  displayName: z.string().trim().min(2).max(120),
  contactEmail: z.string().trim().email().optional().or(z.literal('')),
  defaultAddress: z
    .object({
      label: z.string().trim().min(1).max(40),
      addressLine1: z.string().trim().min(3).max(200),
      addressLine2: z.string().trim().max(200).optional(),
      city: z.string().trim().min(2).max(80),
      state: z.string().trim().min(2).max(80),
      postalCode: z.string().trim().min(3).max(20),
      latitude: z.number().min(-90).max(90),
      longitude: z.number().min(-180).max(180),
    })
    .optional(),
});
