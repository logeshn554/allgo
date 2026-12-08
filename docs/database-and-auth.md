# Database, Auth & Permissions

## 1. Database Schema (`libs/database` & `database/`)

- **ORM & Driver**: Drizzle ORM (`drizzle-orm/node-postgres`) over `pg.Pool` (`max: 20`, `idleTimeoutMillis: 30000`, `connectionTimeoutMillis: 5000`).
- **Config & Migrations**: `drizzle.config.ts` points to `libs/database/src/schema/index.ts` and outputs SQL to `database/migrations/` (initial migration: `0000_jazzy_mentor.sql`).
- **Conventions**: Uses `text` columns with domain/Zod validation instead of PostgreSQL `pgEnum`.

### Schema Modules (`libs/database/src/schema/*`)

1. **`auth` (`auth-schema.ts`)**: `user`, `session`, `account`, `verification`, `organization`, `member`, `invitation`, `rate_limit`.
2. **`users`**: `user_app_access`, `platform_staff_profiles`, `customer_profiles`, `customer_addresses`.
3. **`merchants`**: `merchant_business_types`, `merchant_accounts`, `brands`, `stores`, `store_locations`, `merchant_roles`, `merchant_members`, `merchant_invitations`, `merchant_verification_documents`, `business_hours`, `service_areas`, `home_kitchen_profiles`.
4. **`catalog`**: `catalog_categories`, `catalog_items`, `product_variants`, `food_item_details`, `inventory`, `inventory_movements`, `menus`, `menu_items`, `product_images`, `offers`, `promotions`.
5. **`subscriptions`**: `customer_subscriptions`, `subscription_preferences`, `subscription_notifications`, `merchant_followers`, `merchant_content`, `merchant_announcements`, `merchant_plans`, `merchant_plan_features`, `merchant_plan_subscriptions`, `merchant_subscription_invoices`, `merchant_subscription_payments`.
6. **`orders`**: `shopping_carts`, `cart_items`, `orders`, `order_items`, `order_status_history`, `order_payments`, `payment_transactions`, `refunds`, `customer_reviews`.
7. **`partners`**: `mobility_partner_profiles`, `partner_service_capabilities`, `partner_documents`, `partner_vehicles`, `partner_vehicle_documents`, `partner_availability`, `partner_location_updates`, `partner_earnings`, `partner_payouts`, `partner_ratings`.
8. **`deliveries`**: `delivery_jobs`, `delivery_assignments`, `delivery_tracking_events`, `delivery_proofs`.
9. **`rides`**: `ride_categories`, `ride_requests`, `ride_quotes`, `ride_assignments`, `ride_trips` (includes `startPin` & `shareToken`), `ride_status_history`, `ride_fares`, `ride_payments`, `ride_cancellations`, `ride_safety_events`.
10. **`devices`**: `user_devices`, `device_sessions`, `device_security_events`, `push_device_tokens`.
11. **`admin`**: `platform_settings`, `audit_logs`, `notification_outbox`, `in_app_notifications`, `admin_invitations`.

### Seeding (`database/seeds/seed.ts`)

`runSeed()` idempotently inserts:

- 6 `merchant_business_types` (`brand`, `multi_branch`, `independent_store`, `restaurant`, `home_kitchen`, `individual_seller`)
- 4 `merchant_plans` (`free`, `starter`, `professional`, `enterprise`)
- 3 `ride_categories` (`bike_taxi`, `auto`, `mini_cab`)

---

## 2. Authentication (`libs/auth`)

- **Server (`libs/auth/src/server.ts`)**: Better Auth mounted at `/api/auth` with `drizzleAdapter(db, { provider: 'pg' })`.
- **Plugins**: `phoneNumber` (6-digit OTP, 300s expiry, 5 max attempts, Twilio/console via `@org/notifications`, auto-signup with `generatePlaceholderEmail()`), `admin`, `organization`, and `bearer`.
- **Cookies & Sessions**: `allgo` cookie prefix, `httpOnly`, `sameSite: 'lax'`, 7-day expiry, 5-minute compact cookie cache, DB-backed rate limiting outside `test`.
- **Security Hooks**:
  - Blocks public `/sign-up/email` (`403 FORBIDDEN`).
  - `ADMIN_ONLY_PATHS` (`/sign-in/email`, `/sign-in/phone-number`, password resets) require active `platformStaffProfiles` or `PLATFORM_ROLES` and reject banned users.
  - `databaseHooks.session.create.after` automatically records `user_devices`, `device_sessions`, and `new_login` in `device_security_events` from `x-app-id`, `x-device-id`, `x-device-name`, `x-device-type`, `x-app-version`.
- **Identity Hydration (`libs/auth/src/identity.ts`)**: `resolveAuthenticatedIdentity(headers)` loads session + `userAppAccess`, `platformStaffProfiles`, `customerProfiles`, `merchantMembers`, and `mobilityPartnerProfiles` in parallel into `AuthenticatedIdentity`.

---

## 3. Permissions (`libs/permissions`)

- **Platform Roles (`PLATFORM_ROLES`)**:
  - `super_admin`: All 24 permissions.
  - `admin`: All except `partners:payouts:manage`, `orders:refund`, `finance:read`, `finance:manage`, `settings:manage`.
  - `operations_manager`: Dashboard, merchants/partners read, orders/rides read & manage.
  - `support_manager`: Dashboard, users read & session revoke, orders read/manage, rides read.
  - `finance_manager`: Dashboard, finance, partner payouts, orders read/refund, subscriptions.
  - `verification_manager`: Dashboard, merchants/partners read & verify.
  - `content_moderator`: Dashboard, merchants read, content moderation.
- **Merchant Roles (`MERCHANT_ROLES`)**:
  - `business_owner` (all 13 permissions; bypasses store/brand scoping), `brand_manager`, `store_manager` (scoped to `storeId`), `inventory_manager`, `staff`.
  - `assertMerchantAccess` blocks operational permissions when `verificationStatus !== 'approved'` (allowing only `merchant:read`).
- **Ownership**: `assertCustomerOwnership` and `assertPartnerOwnership` enforce resource-level isolation.
