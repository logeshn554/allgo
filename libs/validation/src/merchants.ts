import { z } from 'zod';
import { MERCHANT_BUSINESS_TYPES, MERCHANT_ROLES, SUBSCRIPTION_TARGET_TYPES } from '@org/constants';
import { phoneNumberSchema } from './auth';

export const merchantOnboardingSchema = z.object({
  ownerName: z.string().trim().min(2).max(120),
  businessName: z.string().trim().min(2).max(160),
  businessType: z.enum([
    MERCHANT_BUSINESS_TYPES.BRAND,
    MERCHANT_BUSINESS_TYPES.MULTI_BRANCH,
    MERCHANT_BUSINESS_TYPES.INDEPENDENT_STORE,
    MERCHANT_BUSINESS_TYPES.RESTAURANT,
    MERCHANT_BUSINESS_TYPES.HOME_KITCHEN,
    MERCHANT_BUSINESS_TYPES.INDIVIDUAL_SELLER,
  ]),
  contactEmail: z.string().trim().email().optional().or(z.literal('')),
  description: z.string().trim().max(1000).optional(),
  storeName: z.string().trim().min(2).max(160),
  addressLine1: z.string().trim().min(3).max(200),
  city: z.string().trim().min(2).max(80),
  state: z.string().trim().min(2).max(80),
  postalCode: z.string().trim().min(3).max(20),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  serviceRadiusKm: z.number().min(0.5).max(100).default(5),
  fssaiLicenseNumber: z.string().trim().max(60).optional(),
  maxDailyOrders: z.number().int().min(1).max(1000).optional(),
});

export const createBrandSchema = z.object({
  name: z.string().trim().min(2).max(160),
  description: z.string().trim().max(1000).optional(),
  logoUrl: z.string().url().optional(),
  coverImageUrl: z.string().url().optional(),
});

export const createStoreSchema = z.object({
  brandId: z.string().uuid().optional(),
  name: z.string().trim().min(2).max(160),
  description: z.string().trim().max(1000).optional(),
  phone: phoneNumberSchema.optional(),
  addressLine1: z.string().trim().min(3).max(200),
  city: z.string().trim().min(2).max(80),
  state: z.string().trim().min(2).max(80),
  postalCode: z.string().trim().min(3).max(20),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  serviceRadiusKm: z.number().min(0.5).max(100).default(5),
  preparationTimeMinutes: z.number().int().min(5).max(180).default(25),
});

export const inviteMerchantMemberSchema = z.object({
  phoneNumber: phoneNumberSchema,
  name: z.string().trim().min(2).max(120),
  role: z.enum([
    MERCHANT_ROLES.BRAND_MANAGER,
    MERCHANT_ROLES.STORE_MANAGER,
    MERCHANT_ROLES.INVENTORY_MANAGER,
    MERCHANT_ROLES.STAFF,
  ]),
  brandId: z.string().uuid().optional(),
  storeId: z.string().uuid().optional(),
});

export const customerSubscribeSchema = z.object({
  targetType: z.enum([
    SUBSCRIPTION_TARGET_TYPES.BRAND,
    SUBSCRIPTION_TARGET_TYPES.STORE,
    SUBSCRIPTION_TARGET_TYPES.HOME_KITCHEN,
    SUBSCRIPTION_TARGET_TYPES.SELLER,
  ]),
  targetId: z.string().uuid(),
  notifyNewProducts: z.boolean().default(true),
  notifyOffers: z.boolean().default(true),
  notifyAnnouncements: z.boolean().default(true),
});

export const nearbyDiscoverySchema = z.object({
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
  radiusKm: z.coerce.number().min(0.5).max(50).default(10),
  businessType: z
    .enum([
      MERCHANT_BUSINESS_TYPES.BRAND,
      MERCHANT_BUSINESS_TYPES.MULTI_BRANCH,
      MERCHANT_BUSINESS_TYPES.INDEPENDENT_STORE,
      MERCHANT_BUSINESS_TYPES.RESTAURANT,
      MERCHANT_BUSINESS_TYPES.HOME_KITCHEN,
      MERCHANT_BUSINESS_TYPES.INDIVIDUAL_SELLER,
    ])
    .optional(),
  brandId: z.string().uuid().optional(),
  search: z.string().trim().max(120).optional(),
});

export const uploadMerchantDocumentSchema = z.object({
  documentType: z.enum(['gst', 'fssai', 'pan', 'trade_license', 'hygiene_cert']),
  documentNumber: z.string().trim().max(100).optional(),
  documentUrl: z.string().url(),
});

export const upsertBusinessHoursSchema = z.object({
  hours: z
    .array(
      z.object({
        dayOfWeek: z.number().int().min(0).max(6),
        openTime: z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:mm format'),
        closeTime: z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:mm format'),
        isClosed: z.boolean().default(false),
      }),
    )
    .min(1)
    .max(7),
});

export const upsertServiceAreasSchema = z.object({
  areas: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(120),
        city: z.string().trim().min(2).max(80),
        centerLatitude: z.number().min(-90).max(90),
        centerLongitude: z.number().min(-180).max(180),
        radiusKm: z.number().min(0.5).max(100).default(5),
        isActive: z.boolean().default(true),
      }),
    )
    .min(1)
    .max(20),
});

export const createMerchantContentSchema = z.object({
  title: z.string().trim().min(2).max(160),
  body: z.string().trim().min(1).max(5000),
  mediaUrls: z.array(z.string().url()).max(10).default([]),
  isPublished: z.boolean().default(true),
});
