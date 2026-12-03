import {
  boolean,
  decimal,
  doublePrecision,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { user } from '../auth/auth-schema.js';

export const mobilityPartnerProfiles = pgTable(
  'mobility_partner_profiles',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: text('user_id')
      .notNull()
      .unique()
      .references(() => user.id, { onDelete: 'cascade' }),
    fullName: text('full_name').notNull(),
    profileImageUrl: text('profile_image_url'),
    city: text('city').notNull(),
    serviceLatitude: doublePrecision('service_latitude').notNull(),
    serviceLongitude: doublePrecision('service_longitude').notNull(),
    serviceRadiusKm: doublePrecision('service_radius_km').notNull().default(15),
    verificationStatus: text('verification_status').notNull().default('pending'),
    status: text('status').notNull().default('active'),
    maxConcurrentDeliveries: integer('max_concurrent_deliveries').notNull().default(2),
    ratingAverage: doublePrecision('rating_average').notNull().default(5),
    ratingCount: integer('rating_count').notNull().default(0),
    verifiedBy: text('verified_by').references(() => user.id, { onDelete: 'set null' }),
    verifiedAt: timestamp('verified_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
    deletedAt: timestamp('deleted_at'),
  },
  (t) => [index('mobility_partner_city_status_idx').on(t.city, t.verificationStatus)],
);

export const partnerServiceCapabilities = pgTable(
  'partner_service_capabilities',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    partnerId: uuid('partner_id')
      .notNull()
      .references(() => mobilityPartnerProfiles.id, { onDelete: 'cascade' }),
    capability: text('capability').notNull(), // delivery | ride
    isApproved: boolean('is_approved').notNull().default(false),
    isEnabled: boolean('is_enabled').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [uniqueIndex('partner_capabilities_uidx').on(t.partnerId, t.capability)],
);

export const partnerDocuments = pgTable(
  'partner_documents',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    partnerId: uuid('partner_id')
      .notNull()
      .references(() => mobilityPartnerProfiles.id, { onDelete: 'cascade' }),
    documentType: text('document_type').notNull(), // driving_license | national_id | police_clearance
    documentNumber: text('document_number'),
    documentUrl: text('document_url').notNull(),
    status: text('status').notNull().default('pending'),
    reviewedBy: text('reviewed_by').references(() => user.id, { onDelete: 'set null' }),
    reviewedAt: timestamp('reviewed_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('partner_documents_partner_idx').on(t.partnerId)],
);

export const partnerVehicles = pgTable(
  'partner_vehicles',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    partnerId: uuid('partner_id')
      .notNull()
      .references(() => mobilityPartnerProfiles.id, { onDelete: 'cascade' }),
    vehicleType: text('vehicle_type').notNull(), // bicycle | scooter | motorcycle | car | van
    make: text('make').notNull(),
    model: text('model').notNull(),
    registrationNumber: text('registration_number').notNull().unique(),
    color: text('color'),
    verificationStatus: text('verification_status').notNull().default('pending'),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('partner_vehicles_partner_idx').on(t.partnerId)],
);

export const partnerVehicleDocuments = pgTable(
  'partner_vehicle_documents',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    vehicleId: uuid('vehicle_id')
      .notNull()
      .references(() => partnerVehicles.id, { onDelete: 'cascade' }),
    documentType: text('document_type').notNull(), // rc | insurance | permit
    documentUrl: text('document_url').notNull(),
    status: text('status').notNull().default('pending'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('partner_vehicle_docs_vehicle_idx').on(t.vehicleId)],
);

export const partnerAvailability = pgTable('partner_availability', {
  id: uuid('id').defaultRandom().primaryKey(),
  partnerId: uuid('partner_id')
    .notNull()
    .unique()
    .references(() => mobilityPartnerProfiles.id, { onDelete: 'cascade' }),
  isOnline: boolean('is_online').notNull().default(false),
  activeCapability: text('active_capability'), // delivery | ride
  currentLatitude: doublePrecision('current_latitude'),
  currentLongitude: doublePrecision('current_longitude'),
  lastHeartbeatAt: timestamp('last_heartbeat_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at')
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});

export const partnerLocationUpdates = pgTable(
  'partner_location_updates',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    partnerId: uuid('partner_id')
      .notNull()
      .references(() => mobilityPartnerProfiles.id, { onDelete: 'cascade' }),
    latitude: doublePrecision('latitude').notNull(),
    longitude: doublePrecision('longitude').notNull(),
    heading: doublePrecision('heading'),
    speedKmh: doublePrecision('speed_kmh'),
    activeJobType: text('active_job_type'), // delivery | ride
    activeJobId: uuid('active_job_id'),
    recordedAt: timestamp('recorded_at').defaultNow().notNull(),
  },
  (t) => [index('partner_location_partner_time_idx').on(t.partnerId, t.recordedAt)],
);

export const partnerEarnings = pgTable(
  'partner_earnings',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    partnerId: uuid('partner_id')
      .notNull()
      .references(() => mobilityPartnerProfiles.id, { onDelete: 'cascade' }),
    sourceType: text('source_type').notNull(), // delivery | ride | bonus
    sourceId: uuid('source_id').notNull(),
    grossAmount: decimal('gross_amount', { precision: 12, scale: 2 }).notNull(),
    platformCommission: decimal('platform_commission', {
      precision: 12,
      scale: 2,
    }).notNull(),
    netAmount: decimal('net_amount', { precision: 12, scale: 2 }).notNull(),
    currency: text('currency').notNull().default('INR'),
    status: text('status').notNull().default('settled'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('partner_earnings_partner_idx').on(t.partnerId)],
);

export const partnerPayouts = pgTable(
  'partner_payouts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    partnerId: uuid('partner_id')
      .notNull()
      .references(() => mobilityPartnerProfiles.id, { onDelete: 'cascade' }),
    amount: decimal('amount', { precision: 12, scale: 2 }).notNull(),
    currency: text('currency').notNull().default('INR'),
    status: text('status').notNull().default('pending'), // pending | processing | paid | failed
    referenceNumber: text('reference_number'),
    processedBy: text('processed_by').references(() => user.id, { onDelete: 'set null' }),
    processedAt: timestamp('processed_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('partner_payouts_partner_idx').on(t.partnerId)],
);

export const partnerRatings = pgTable(
  'partner_ratings',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    partnerId: uuid('partner_id')
      .notNull()
      .references(() => mobilityPartnerProfiles.id, { onDelete: 'cascade' }),
    sourceType: text('source_type').notNull(), // delivery | ride
    sourceId: uuid('source_id').notNull(),
    rating: integer('rating').notNull(),
    feedback: text('feedback'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('partner_ratings_partner_idx').on(t.partnerId)],
);
