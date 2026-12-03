import {
  boolean,
  decimal,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { merchantAccounts } from '../merchants/index.js';
import { customerProfiles } from '../users/index.js';

export const customerSubscriptions = pgTable(
  'customer_subscriptions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    customerId: uuid('customer_id')
      .notNull()
      .references(() => customerProfiles.id, { onDelete: 'cascade' }),
    targetType: text('target_type').notNull(), // brand | store | home_kitchen | seller
    targetId: uuid('target_id').notNull(),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (t) => [
    uniqueIndex('customer_subscriptions_uidx').on(t.customerId, t.targetType, t.targetId),
    index('customer_subscriptions_target_idx').on(t.targetType, t.targetId),
  ],
);

export const subscriptionPreferences = pgTable('subscription_preferences', {
  id: uuid('id').defaultRandom().primaryKey(),
  subscriptionId: uuid('subscription_id')
    .notNull()
    .unique()
    .references(() => customerSubscriptions.id, { onDelete: 'cascade' }),
  notifyNewProducts: boolean('notify_new_products').notNull().default(true),
  notifyOffers: boolean('notify_offers').notNull().default(true),
  notifyAnnouncements: boolean('notify_announcements').notNull().default(true),
  updatedAt: timestamp('updated_at')
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});

export const subscriptionNotifications = pgTable(
  'subscription_notifications',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    subscriptionId: uuid('subscription_id')
      .notNull()
      .references(() => customerSubscriptions.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    body: text('body').notNull(),
    eventType: text('event_type').notNull(),
    isRead: boolean('is_read').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('subscription_notifications_sub_idx').on(t.subscriptionId)],
);

export const merchantFollowers = pgTable(
  'merchant_followers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    merchantAccountId: uuid('merchant_account_id')
      .notNull()
      .references(() => merchantAccounts.id, { onDelete: 'cascade' }),
    customerId: uuid('customer_id')
      .notNull()
      .references(() => customerProfiles.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [uniqueIndex('merchant_followers_uidx').on(t.merchantAccountId, t.customerId)],
);

export const merchantContent = pgTable(
  'merchant_content',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    merchantAccountId: uuid('merchant_account_id')
      .notNull()
      .references(() => merchantAccounts.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    body: text('body').notNull(),
    mediaUrls: jsonb('media_urls').$type<string[]>().notNull().default([]),
    isPublished: boolean('is_published').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('merchant_content_merchant_idx').on(t.merchantAccountId)],
);

export const merchantAnnouncements = pgTable(
  'merchant_announcements',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    merchantAccountId: uuid('merchant_account_id')
      .notNull()
      .references(() => merchantAccounts.id, { onDelete: 'cascade' }),
    headline: text('headline').notNull(),
    message: text('message').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('merchant_announcements_merchant_idx').on(t.merchantAccountId)],
);

// Merchant Paid SaaS Plans (completely separate from customer following)
export const merchantPlans = pgTable('merchant_plans', {
  id: uuid('id').defaultRandom().primaryKey(),
  tier: text('tier').notNull().unique(), // free | starter | professional | enterprise
  name: text('name').notNull(),
  description: text('description'),
  monthlyPrice: decimal('monthly_price', { precision: 12, scale: 2 }).notNull(),
  annualPrice: decimal('annual_price', { precision: 12, scale: 2 }).notNull(),
  currency: text('currency').notNull().default('INR'),
  maxStores: integer('max_stores').notNull().default(1),
  maxStaff: integer('max_staff').notNull().default(2),
  maxProducts: integer('max_products').notNull().default(50),
  maxMonthlyOrders: integer('max_monthly_orders').notNull().default(200),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const merchantPlanFeatures = pgTable(
  'merchant_plan_features',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    planId: uuid('plan_id')
      .notNull()
      .references(() => merchantPlans.id, { onDelete: 'cascade' }),
    featureKey: text('feature_key').notNull(),
    featureLabel: text('feature_label').notNull(),
    enabled: boolean('enabled').notNull().default(true),
  },
  (t) => [index('merchant_plan_features_plan_idx').on(t.planId)],
);

export const merchantPlanSubscriptions = pgTable(
  'merchant_plan_subscriptions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    merchantAccountId: uuid('merchant_account_id')
      .notNull()
      .references(() => merchantAccounts.id, { onDelete: 'cascade' }),
    planId: uuid('plan_id')
      .notNull()
      .references(() => merchantPlans.id, { onDelete: 'restrict' }),
    billingCycle: text('billing_cycle').notNull().default('monthly'), // monthly | annual
    status: text('status').notNull().default('active'), // active | past_due | cancelled | expired
    currentPeriodStart: timestamp('current_period_start').notNull(),
    currentPeriodEnd: timestamp('current_period_end').notNull(),
    cancelAtPeriodEnd: boolean('cancel_at_period_end').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (t) => [index('merchant_plan_subs_merchant_idx').on(t.merchantAccountId)],
);

export const merchantSubscriptionInvoices = pgTable(
  'merchant_subscription_invoices',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    subscriptionId: uuid('subscription_id')
      .notNull()
      .references(() => merchantPlanSubscriptions.id, { onDelete: 'cascade' }),
    invoiceNumber: text('invoice_number').notNull().unique(),
    amount: decimal('amount', { precision: 12, scale: 2 }).notNull(),
    currency: text('currency').notNull().default('INR'),
    status: text('status').notNull().default('pending'), // pending | paid | failed | void
    dueDate: timestamp('due_date').notNull(),
    paidAt: timestamp('paid_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('merchant_sub_invoices_sub_idx').on(t.subscriptionId)],
);

export const merchantSubscriptionPayments = pgTable(
  'merchant_subscription_payments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    invoiceId: uuid('invoice_id')
      .notNull()
      .references(() => merchantSubscriptionInvoices.id, { onDelete: 'cascade' }),
    provider: text('provider').notNull(),
    providerTransactionId: text('provider_transaction_id').notNull(),
    amount: decimal('amount', { precision: 12, scale: 2 }).notNull(),
    status: text('status').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('merchant_sub_payments_invoice_idx').on(t.invoiceId)],
);
