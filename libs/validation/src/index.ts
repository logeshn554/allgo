import { z } from 'zod';
import {
  APP_IDS,
  MERCHANT_BUSINESS_TYPES,
  MERCHANT_ROLES,
  ORDER_TYPES,
  PARTNER_CAPABILITIES,
  PLATFORM_ROLES,
  SUBSCRIPTION_TARGET_TYPES,
} from '@org/constants';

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

export const createCatalogItemSchema = z.object({
  storeId: z.string().uuid(),
  categoryId: z.string().uuid().optional(),
  name: z.string().trim().min(2).max(160),
  description: z.string().trim().max(1500).optional(),
  itemType: z.enum(['food', 'grocery', 'product', 'home_food']),
  basePrice: z.number().nonnegative(),
  sku: z.string().trim().max(64).optional(),
  stockQuantity: z.number().int().min(0).default(100),
  preparationTimeMinutes: z.number().int().min(1).max(240).optional(),
  ingredients: z.array(z.string().trim().max(80)).optional(),
  allergens: z.array(z.string().trim().max(80)).optional(),
  isVegetarian: z.boolean().optional(),
});

export const addToCartSchema = z.object({
  storeId: z.string().uuid(),
  catalogItemId: z.string().uuid(),
  variantId: z.string().uuid().optional(),
  quantity: z.number().int().min(1).max(50),
  notes: z.string().trim().max(300).optional(),
});

export const createOrderSchema = z.object({
  storeId: z.string().uuid(),
  addressId: z.string().uuid(),
  orderType: z.enum([
    ORDER_TYPES.FOOD,
    ORDER_TYPES.GROCERY,
    ORDER_TYPES.PRODUCT,
    ORDER_TYPES.HOME_FOOD,
  ]),
  paymentMethod: z.enum(['online', 'cod', 'wallet']).default('online'),
  notes: z.string().trim().max(500).optional(),
  idempotencyKey: z.string().trim().min(8).max(128),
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

export const partnerOnboardingSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  city: z.string().trim().min(2).max(80),
  serviceLatitude: z.number().min(-90).max(90),
  serviceLongitude: z.number().min(-180).max(180),
  capabilities: z.array(z.enum([PARTNER_CAPABILITIES.DELIVERY, PARTNER_CAPABILITIES.RIDE])).min(1),
  vehicle: z.object({
    vehicleType: z.enum(['bicycle', 'scooter', 'motorcycle', 'car', 'van']),
    make: z.string().trim().min(1).max(60),
    model: z.string().trim().min(1).max(60),
    registrationNumber: z.string().trim().min(4).max(30),
    color: z.string().trim().max(30).optional(),
  }),
});

export const partnerAvailabilitySchema = z.object({
  isOnline: z.boolean(),
  activeCapability: z.enum([PARTNER_CAPABILITIES.DELIVERY, PARTNER_CAPABILITIES.RIDE]).optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
});

export const rideEstimateSchema = z.object({
  pickupLatitude: z.number().min(-90).max(90),
  pickupLongitude: z.number().min(-180).max(180),
  dropoffLatitude: z.number().min(-90).max(90),
  dropoffLongitude: z.number().min(-180).max(180),
});

export const rideRequestSchema = rideEstimateSchema.extend({
  categoryId: z.string().uuid(),
  pickupAddress: z.string().trim().min(3).max(300),
  dropoffAddress: z.string().trim().min(3).max(300),
  paymentMethod: z.enum(['online', 'cash', 'wallet']).default('cash'),
  idempotencyKey: z.string().trim().min(8).max(128),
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

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(120).optional(),
});
