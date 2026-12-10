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
import { user } from '../auth/auth-schema.js';
import { deliveryJobs } from '../deliveries/index.js';
import { mobilityPartnerProfiles } from '../partners/index.js';
import { customerProfiles } from '../users/index.js';

export const rideCategories = pgTable('ride_categories', {
  id: uuid('id').defaultRandom().primaryKey(),
  code: text('code').notNull().unique(), // bike_taxi | auto | mini_cab | sedan | suv
  name: text('name').notNull(),
  vehicleType: text('vehicle_type').notNull(),
  baseFare: decimal('base_fare', { precision: 12, scale: 2 }).notNull(),
  perKmRate: decimal('per_km_rate', { precision: 12, scale: 2 }).notNull(),
  perMinuteRate: decimal('per_minute_rate', { precision: 12, scale: 2 }).notNull(),
  minimumFare: decimal('minimum_fare', { precision: 12, scale: 2 }).notNull(),
  waitingChargePerMinute: decimal('waiting_charge_per_minute', {
    precision: 12,
    scale: 2,
  })
    .notNull()
    .default('1.00'),
  cancellationFee: decimal('cancellation_fee', { precision: 12, scale: 2 })
    .notNull()
    .default('20.00'),
  platformCommissionPercent: decimal('platform_commission_percent', {
    precision: 5,
    scale: 2,
  })
    .notNull()
    .default('15.00'),
  currency: text('currency').notNull().default('INR'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const rideRequests = pgTable(
  'ride_requests',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    idempotencyKey: text('idempotency_key').notNull().unique(),
    customerId: uuid('customer_id')
      .notNull()
      .references(() => customerProfiles.id, { onDelete: 'restrict' }),
    categoryId: uuid('category_id')
      .notNull()
      .references(() => rideCategories.id, { onDelete: 'restrict' }),
    sourceDeliveryJobId: uuid('source_delivery_job_id').references(() => deliveryJobs.id, {
      onDelete: 'set null',
    }),
    preferredPartnerId: uuid('preferred_partner_id').references(() => mobilityPartnerProfiles.id, {
      onDelete: 'set null',
    }),
    handoffExpiresAt: timestamp('handoff_expires_at'),
    pickupAddress: text('pickup_address').notNull(),
    pickupLatitude: doublePrecision('pickup_latitude').notNull(),
    pickupLongitude: doublePrecision('pickup_longitude').notNull(),
    dropoffAddress: text('dropoff_address').notNull(),
    dropoffLatitude: doublePrecision('dropoff_latitude').notNull(),
    dropoffLongitude: doublePrecision('dropoff_longitude').notNull(),
    estimatedDistanceKm: doublePrecision('estimated_distance_km').notNull(),
    estimatedDurationMin: integer('estimated_duration_min').notNull(),
    estimatedFare: decimal('estimated_fare', { precision: 12, scale: 2 }).notNull(),
    paymentMethod: text('payment_method').notNull().default('cash'),
    status: text('status').notNull().default('requested'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (t) => [
    index('ride_requests_customer_idx').on(t.customerId),
    index('ride_requests_status_idx').on(t.status),
  ],
);

export const rideQuotes = pgTable(
  'ride_quotes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    customerId: uuid('customer_id').references(() => customerProfiles.id, {
      onDelete: 'set null',
    }),
    categoryId: uuid('category_id')
      .notNull()
      .references(() => rideCategories.id, { onDelete: 'cascade' }),
    distanceKm: doublePrecision('distance_km').notNull(),
    estimatedDurationMin: integer('estimated_duration_min').notNull(),
    totalFare: decimal('total_fare', { precision: 12, scale: 2 }).notNull(),
    expiresAt: timestamp('expires_at').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('ride_quotes_customer_idx').on(t.customerId)],
);

export const rideAssignments = pgTable(
  'ride_assignments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    rideRequestId: uuid('ride_request_id')
      .notNull()
      .references(() => rideRequests.id, { onDelete: 'cascade' }),
    partnerId: uuid('partner_id')
      .notNull()
      .references(() => mobilityPartnerProfiles.id, { onDelete: 'cascade' }),
    status: text('status').notNull().default('offered'), // offered | accepted | declined | expired
    respondedAt: timestamp('responded_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('ride_assignments_request_idx').on(t.rideRequestId)],
);

export const rideTrips = pgTable(
  'ride_trips',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    rideRequestId: uuid('ride_request_id')
      .notNull()
      .unique()
      .references(() => rideRequests.id, { onDelete: 'cascade' }),
    customerId: uuid('customer_id')
      .notNull()
      .references(() => customerProfiles.id, { onDelete: 'restrict' }),
    partnerId: uuid('partner_id').references(() => mobilityPartnerProfiles.id, {
      onDelete: 'set null',
    }),
    categoryId: uuid('category_id')
      .notNull()
      .references(() => rideCategories.id, { onDelete: 'restrict' }),
    status: text('status').notNull().default('partner_assigned'),
    startPin: text('start_pin').notNull(),
    shareToken: text('share_token').notNull().unique(),
    startedAt: timestamp('started_at'),
    completedAt: timestamp('completed_at'),
    actualDistanceKm: doublePrecision('actual_distance_km'),
    actualDurationMin: integer('actual_duration_min'),
    finalFare: decimal('final_fare', { precision: 12, scale: 2 }),
    currency: text('currency').notNull().default('INR'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (t) => [
    index('ride_trips_customer_idx').on(t.customerId),
    index('ride_trips_partner_idx').on(t.partnerId),
  ],
);

export const rideStatusHistory = pgTable(
  'ride_status_history',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    rideTripId: uuid('ride_trip_id')
      .notNull()
      .references(() => rideTrips.id, { onDelete: 'cascade' }),
    fromStatus: text('from_status'),
    toStatus: text('to_status').notNull(),
    changedByUserId: text('changed_by_user_id').references(() => user.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('ride_status_history_trip_idx').on(t.rideTripId)],
);

export const rideFares = pgTable('ride_fares', {
  id: uuid('id').defaultRandom().primaryKey(),
  rideTripId: uuid('ride_trip_id')
    .notNull()
    .unique()
    .references(() => rideTrips.id, { onDelete: 'cascade' }),
  baseFare: decimal('base_fare', { precision: 12, scale: 2 }).notNull(),
  distanceFare: decimal('distance_fare', { precision: 12, scale: 2 }).notNull(),
  timeFare: decimal('time_fare', { precision: 12, scale: 2 }).notNull(),
  waitingFare: decimal('waiting_fare', { precision: 12, scale: 2 }).notNull().default('0.00'),
  platformCommission: decimal('platform_commission', {
    precision: 12,
    scale: 2,
  }).notNull(),
  partnerEarnings: decimal('partner_earnings', { precision: 12, scale: 2 }).notNull(),
  totalFare: decimal('total_fare', { precision: 12, scale: 2 }).notNull(),
  currency: text('currency').notNull().default('INR'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const ridePayments = pgTable(
  'ride_payments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    rideTripId: uuid('ride_trip_id')
      .notNull()
      .references(() => rideTrips.id, { onDelete: 'cascade' }),
    paymentMethod: text('payment_method').notNull(),
    amount: decimal('amount', { precision: 12, scale: 2 }).notNull(),
    status: text('status').notNull().default('pending'),
    providerTransactionId: text('provider_transaction_id'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('ride_payments_trip_idx').on(t.rideTripId)],
);

export const rideCancellations = pgTable('ride_cancellations', {
  id: uuid('id').defaultRandom().primaryKey(),
  rideRequestId: uuid('ride_request_id')
    .notNull()
    .references(() => rideRequests.id, { onDelete: 'cascade' }),
  cancelledByRole: text('cancelled_by_role').notNull(), // customer | partner | system | admin
  reason: text('reason').notNull(),
  cancellationFee: decimal('cancellation_fee', { precision: 12, scale: 2 })
    .notNull()
    .default('0.00'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const rideSafetyEvents = pgTable(
  'ride_safety_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    rideTripId: uuid('ride_trip_id')
      .notNull()
      .references(() => rideTrips.id, { onDelete: 'cascade' }),
    reportedByUserId: text('reported_by_user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    eventType: text('event_type').notNull(), // sos | route_deviation | support_alert
    latitude: doublePrecision('latitude'),
    longitude: doublePrecision('longitude'),
    notes: text('notes'),
    status: text('status').notNull().default('open'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('ride_safety_events_trip_idx').on(t.rideTripId)],
);
