import {
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { user } from '../auth/auth-schema.js';

export const merchantBusinessTypes = pgTable('merchant_business_types', {
  id: uuid('id').defaultRandom().primaryKey(),
  code: text('code').notNull().unique(), // brand | multi_branch | independent_store | restaurant | home_kitchen | individual_seller
  name: text('name').notNull(),
  description: text('description'),
  requiresFoodSafetyDoc: boolean('requires_food_safety_doc').notNull().default(false),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const merchantAccounts = pgTable(
  'merchant_accounts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ownerUserId: text('owner_user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'restrict' }),
    businessName: text('business_name').notNull(),
    slug: text('slug').notNull().unique(),
    businessType: text('business_type').notNull(),
    contactEmail: text('contact_email'),
    contactPhone: text('contact_phone'),
    description: text('description'),
    verificationStatus: text('verification_status').notNull().default('pending'),
    status: text('status').notNull().default('active'),
    verifiedBy: text('verified_by').references(() => user.id, { onDelete: 'set null' }),
    verifiedAt: timestamp('verified_at'),
    rejectionReason: text('rejection_reason'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
    deletedAt: timestamp('deleted_at'),
  },
  (t) => [
    index('merchant_accounts_owner_idx').on(t.ownerUserId),
    index('merchant_accounts_type_status_idx').on(t.businessType, t.verificationStatus),
  ],
);

export const brands = pgTable(
  'brands',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    merchantAccountId: uuid('merchant_account_id')
      .notNull()
      .references(() => merchantAccounts.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    slug: text('slug').notNull().unique(),
    description: text('description'),
    logoUrl: text('logo_url'),
    coverImageUrl: text('cover_image_url'),
    isVerified: boolean('is_verified').notNull().default(false),
    isActive: boolean('is_active').notNull().default(true),
    followerCount: integer('follower_count').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
    deletedAt: timestamp('deleted_at'),
  },
  (t) => [index('brands_merchant_idx').on(t.merchantAccountId)],
);

export const stores = pgTable(
  'stores',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    merchantAccountId: uuid('merchant_account_id')
      .notNull()
      .references(() => merchantAccounts.id, { onDelete: 'cascade' }),
    brandId: uuid('brand_id').references(() => brands.id, { onDelete: 'set null' }),
    name: text('name').notNull(),
    slug: text('slug').notNull().unique(),
    description: text('description'),
    phone: text('phone'),
    isOpen: boolean('is_open').notNull().default(true),
    isDiscoverable: boolean('is_discoverable').notNull().default(false),
    verificationStatus: text('verification_status').notNull().default('pending'),
    serviceRadiusKm: doublePrecision('service_radius_km').notNull().default(5),
    preparationTimeMinutes: integer('preparation_time_minutes').notNull().default(25),
    ratingAverage: doublePrecision('rating_average').notNull().default(0),
    ratingCount: integer('rating_count').notNull().default(0),
    followerCount: integer('follower_count').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
    deletedAt: timestamp('deleted_at'),
  },
  (t) => [
    index('stores_merchant_idx').on(t.merchantAccountId),
    index('stores_brand_idx').on(t.brandId),
    index('stores_discoverable_idx').on(t.isDiscoverable, t.verificationStatus),
  ],
);

export const storeLocations = pgTable(
  'store_locations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    storeId: uuid('store_id')
      .notNull()
      .unique()
      .references(() => stores.id, { onDelete: 'cascade' }),
    addressLine1: text('address_line1').notNull(),
    addressLine2: text('address_line2'),
    city: text('city').notNull(),
    state: text('state').notNull(),
    postalCode: text('postal_code').notNull(),
    country: text('country').notNull().default('IN'),
    latitude: doublePrecision('latitude').notNull(),
    longitude: doublePrecision('longitude').notNull(),
    hideExactAddress: boolean('hide_exact_address').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (t) => [
    index('store_locations_geo_idx').on(t.latitude, t.longitude),
    index('store_locations_city_idx').on(t.city),
  ],
);

export const merchantRoles = pgTable('merchant_roles', {
  id: uuid('id').defaultRandom().primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  permissions: jsonb('permissions').$type<string[]>().notNull().default([]),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const merchantMembers = pgTable(
  'merchant_members',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    merchantAccountId: uuid('merchant_account_id')
      .notNull()
      .references(() => merchantAccounts.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    role: text('role').notNull(), // business_owner | brand_manager | store_manager | inventory_manager | staff
    brandId: uuid('brand_id').references(() => brands.id, { onDelete: 'cascade' }),
    storeId: uuid('store_id').references(() => stores.id, { onDelete: 'cascade' }),
    status: text('status').notNull().default('active'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (t) => [
    uniqueIndex('merchant_members_scope_uidx').on(t.merchantAccountId, t.userId, t.storeId),
    index('merchant_members_user_idx').on(t.userId),
  ],
);

export const merchantInvitations = pgTable(
  'merchant_invitations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    merchantAccountId: uuid('merchant_account_id')
      .notNull()
      .references(() => merchantAccounts.id, { onDelete: 'cascade' }),
    phoneNumber: text('phone_number').notNull(),
    name: text('name').notNull(),
    role: text('role').notNull(),
    brandId: uuid('brand_id').references(() => brands.id, { onDelete: 'set null' }),
    storeId: uuid('store_id').references(() => stores.id, { onDelete: 'set null' }),
    invitedBy: text('invited_by')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    status: text('status').notNull().default('pending'),
    expiresAt: timestamp('expires_at').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('merchant_invitations_phone_idx').on(t.phoneNumber)],
);

export const merchantVerificationDocuments = pgTable(
  'merchant_verification_documents',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    merchantAccountId: uuid('merchant_account_id')
      .notNull()
      .references(() => merchantAccounts.id, { onDelete: 'cascade' }),
    documentType: text('document_type').notNull(), // gst | fssai | pan | trade_license | hygiene_cert
    documentNumber: text('document_number'),
    documentUrl: text('document_url').notNull(),
    status: text('status').notNull().default('pending'),
    reviewedBy: text('reviewed_by').references(() => user.id, { onDelete: 'set null' }),
    reviewedAt: timestamp('reviewed_at'),
    reviewNotes: text('review_notes'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('merchant_docs_merchant_idx').on(t.merchantAccountId)],
);

export const businessHours = pgTable(
  'business_hours',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    storeId: uuid('store_id')
      .notNull()
      .references(() => stores.id, { onDelete: 'cascade' }),
    dayOfWeek: integer('day_of_week').notNull(), // 0-6
    openTime: text('open_time').notNull(), // HH:mm
    closeTime: text('close_time').notNull(), // HH:mm
    isClosed: boolean('is_closed').notNull().default(false),
  },
  (t) => [uniqueIndex('business_hours_store_day_uidx').on(t.storeId, t.dayOfWeek)],
);

export const serviceAreas = pgTable(
  'service_areas',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    storeId: uuid('store_id').references(() => stores.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    city: text('city').notNull(),
    centerLatitude: doublePrecision('center_latitude').notNull(),
    centerLongitude: doublePrecision('center_longitude').notNull(),
    radiusKm: doublePrecision('radius_km').notNull().default(5),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('service_areas_city_idx').on(t.city)],
);

export const homeKitchenProfiles = pgTable('home_kitchen_profiles', {
  id: uuid('id').defaultRandom().primaryKey(),
  merchantAccountId: uuid('merchant_account_id')
    .notNull()
    .unique()
    .references(() => merchantAccounts.id, { onDelete: 'cascade' }),
  storeId: uuid('store_id')
    .notNull()
    .unique()
    .references(() => stores.id, { onDelete: 'cascade' }),
  chefDisplayName: text('chef_display_name').notNull(),
  cuisineSpecialties: jsonb('cuisine_specialties').$type<string[]>().notNull().default([]),
  fssaiRegistrationNumber: text('fssai_registration_number'),
  compliancePolicyCode: text('compliance_policy_code').notNull().default('IN_HOME_FOOD_BASIC'),
  maxDailyOrders: integer('max_daily_orders').notNull().default(20),
  ordersAcceptedToday: integer('orders_accepted_today').notNull().default(0),
  isAcceptingOrdersToday: boolean('is_accepting_orders_today').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at')
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});
