import { boolean, index, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { session, user } from '../auth/auth-schema.js';

export const userDevices = pgTable(
  'user_devices',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    installationId: text('installation_id').notNull(),
    deviceName: text('device_name').notNull(),
    deviceType: text('device_type').notNull(), // web | ios | android
    os: text('os'),
    browser: text('browser'),
    appId: text('app_id').notNull(), // admin | customer | merchant | driver
    appVersion: text('app_version'),
    isTrusted: boolean('is_trusted').notNull().default(false),
    lastActiveAt: timestamp('last_active_at').defaultNow().notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('user_devices_user_install_app_uidx').on(t.userId, t.installationId, t.appId),
    index('user_devices_user_idx').on(t.userId),
  ],
);

export const deviceSessions = pgTable(
  'device_sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    deviceId: uuid('device_id')
      .notNull()
      .references(() => userDevices.id, { onDelete: 'cascade' }),
    sessionId: text('session_id')
      .notNull()
      .unique()
      .references(() => session.id, { onDelete: 'cascade' }),
    appId: text('app_id').notNull(),
    ipAddress: text('ip_address'),
    lastSeenAt: timestamp('last_seen_at').defaultNow().notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('device_sessions_device_idx').on(t.deviceId)],
);

export const deviceSecurityEvents = pgTable(
  'device_security_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    deviceId: uuid('device_id').references(() => userDevices.id, {
      onDelete: 'set null',
    }),
    eventType: text('event_type').notNull(), // new_login | session_revoked | suspicious_ip | account_suspended
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    metadata: text('metadata'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('device_security_events_user_idx').on(t.userId)],
);

export const pushDeviceTokens = pgTable(
  'push_device_tokens',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    deviceId: uuid('device_id')
      .notNull()
      .references(() => userDevices.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    platform: text('platform').notNull(), // web | expo | fcm | apns
    token: text('token').notNull().unique(),
    isActive: boolean('is_active').notNull().default(true),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (t) => [index('push_device_tokens_user_idx').on(t.userId)],
);
