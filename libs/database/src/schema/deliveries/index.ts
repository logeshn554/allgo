import {
  decimal,
  doublePrecision,
  index,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import { orders } from '../orders/index.js';
import { mobilityPartnerProfiles } from '../partners/index.js';

export const deliveryJobs = pgTable(
  'delivery_jobs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    orderId: uuid('order_id')
      .notNull()
      .unique()
      .references(() => orders.id, { onDelete: 'cascade' }),
    partnerId: uuid('partner_id').references(() => mobilityPartnerProfiles.id, {
      onDelete: 'set null',
    }),
    status: text('status').notNull().default('pending_assignment'),
    pickupLatitude: doublePrecision('pickup_latitude').notNull(),
    pickupLongitude: doublePrecision('pickup_longitude').notNull(),
    dropoffLatitude: doublePrecision('dropoff_latitude').notNull(),
    dropoffLongitude: doublePrecision('dropoff_longitude').notNull(),
    estimatedDistanceKm: doublePrecision('estimated_distance_km').notNull(),
    payoutAmount: decimal('payout_amount', { precision: 12, scale: 2 }).notNull(),
    currency: text('currency').notNull().default('INR'),
    pickedUpAt: timestamp('picked_up_at'),
    deliveredAt: timestamp('delivered_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (t) => [
    index('delivery_jobs_status_idx').on(t.status),
    index('delivery_jobs_partner_idx').on(t.partnerId),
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
