import {
  boolean,
  decimal,
  doublePrecision,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import { stores } from '../merchants/index.js';
import { orderBundles, orders } from '../orders/index.js';
import { mobilityPartnerProfiles } from '../partners/index.js';
import { customerProfiles } from '../users/index.js';

export const deliveryJobs = pgTable(
  'delivery_jobs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    orderId: uuid('order_id')
      .unique()
      .references(() => orders.id, { onDelete: 'cascade' }),
    bundleId: uuid('bundle_id')
      .unique()
      .references(() => orderBundles.id, { onDelete: 'cascade' }),
    partnerId: uuid('partner_id').references(() => mobilityPartnerProfiles.id, {
      onDelete: 'set null',
    }),
    customerId: uuid('customer_id').references(() => customerProfiles.id, {
      onDelete: 'set null',
    }),
    status: text('status').notNull().default('pending_assignment'),
    pickupLatitude: doublePrecision('pickup_latitude').notNull(),
    pickupLongitude: doublePrecision('pickup_longitude').notNull(),
    dropoffLatitude: doublePrecision('dropoff_latitude').notNull(),
    dropoffLongitude: doublePrecision('dropoff_longitude').notNull(),
    estimatedDistanceKm: doublePrecision('estimated_distance_km').notNull(),
    feeAmount: decimal('fee_amount', { precision: 12, scale: 2 }),
    paymentMethod: text('payment_method'),
    paymentStatus: text('payment_status'),
    recipientName: text('recipient_name'),
    recipientPhone: text('recipient_phone'),
    idempotencyKey: text('idempotency_key').unique(),
    payoutAmount: decimal('payout_amount', { precision: 12, scale: 2 }).notNull(),
    currency: text('currency').notNull().default('INR'),
    pickedUpAt: timestamp('picked_up_at'),
    deliveredAt: timestamp('delivered_at'),
    rideHandoffEligible: boolean('ride_handoff_eligible').notNull().default(false),
    rideHandoffExpiresAt: timestamp('ride_handoff_expires_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (t) => [
    index('delivery_jobs_status_idx').on(t.status),
    index('delivery_jobs_partner_idx').on(t.partnerId),
    index('delivery_jobs_customer_idx').on(t.customerId),
  ],
);

export const deliveryAssignments = pgTable(
  'delivery_assignments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    deliveryJobId: uuid('delivery_job_id')
      .notNull()
      .references(() => deliveryJobs.id, { onDelete: 'cascade' }),
    partnerId: uuid('partner_id')
      .notNull()
      .references(() => mobilityPartnerProfiles.id, { onDelete: 'cascade' }),
    status: text('status').notNull().default('offered'), // offered | accepted | declined | expired
    respondedAt: timestamp('responded_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('delivery_assignments_job_idx').on(t.deliveryJobId)],
);

export const deliveryTrackingEvents = pgTable(
  'delivery_tracking_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    deliveryJobId: uuid('delivery_job_id')
      .notNull()
      .references(() => deliveryJobs.id, { onDelete: 'cascade' }),
    status: text('status').notNull(),
    latitude: doublePrecision('latitude'),
    longitude: doublePrecision('longitude'),
    note: text('note'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('delivery_tracking_job_idx').on(t.deliveryJobId)],
);

export const deliveryProofs = pgTable('delivery_proofs', {
  id: uuid('id').defaultRandom().primaryKey(),
  deliveryJobId: uuid('delivery_job_id')
    .notNull()
    .unique()
    .references(() => deliveryJobs.id, { onDelete: 'cascade' }),
  photoUrl: text('photo_url'),
  recipientName: text('recipient_name'),
  otpVerified: text('otp_verified'),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const deliveryStops = pgTable(
  'delivery_stops',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    deliveryJobId: uuid('delivery_job_id')
      .notNull()
      .references(() => deliveryJobs.id, { onDelete: 'cascade' }),
    orderId: uuid('order_id').references(() => orders.id, { onDelete: 'cascade' }),
    storeId: uuid('store_id').references(() => stores.id, { onDelete: 'set null' }),
    stopType: text('stop_type').notNull(), // pickup | dropoff
    sequence: integer('sequence').notNull(),
    addressLabel: text('address_label').notNull(),
    latitude: doublePrecision('latitude').notNull(),
    longitude: doublePrecision('longitude').notNull(),
    status: text('status').notNull().default('pending'), // pending | arrived | completed
    arrivedAt: timestamp('arrived_at'),
    completedAt: timestamp('completed_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('delivery_stops_job_seq_idx').on(t.deliveryJobId, t.sequence)],
);
