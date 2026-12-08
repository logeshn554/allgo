# Architecture & Workspace Map

AllGo is structured as an **Nx 24.1.0** monorepo using **pnpm workspaces** (`pnpm-workspace.yaml`) and **TypeScript project references** (`tsconfig.base.json` with `customConditions: ["@org/source"]`).

## 1. Repository Structure

### Active Nx Projects (27)

- **Backend (`apps/api`)**: `api` — NestJS 12 REST + SSE API and Better Auth host.
- **Web (`apps/web/*`)**: `web-admin`, `web-customer`, `web-merchant`, `web-driver` — Next.js 16 App Router frontends.
- **Mobile (`apps/mobile/*`)**: `mobile-customer`, `mobile-merchant`, `mobile-driver` — Expo 56 / React Native 0.85 apps.
- **UI Packages (`packages/ui/*`)**:
  - `ui-web` (`@org/ui-web`) — Shared HeroUI v3 web components, auth forms, shells, and `next-themes` providers.
  - `ui-mobile` (`@org/ui-mobile`) — Shared HeroUI Native + Uniwind mobile components, theme tokens, and navigation options.
- **Shared Packages & Libraries**:
  - `packages/notifications` (`@org/notifications`) — Twilio SMS OTP sender and multi-channel (`sms`, `email`, `push`, `in_app`) dispatchers.
  - `libs/constants` (`@org/constants`) — Canonical enums/constants (`APP_IDS`, `PLATFORM_ROLES`, `MERCHANT_ROLES`, `MERCHANT_BUSINESS_TYPES`, `ORDER_STATUSES`, `DELIVERY_JOB_STATUSES`, `RIDE_STATUSES`, `VERIFICATION_STATUSES`, `PAYMENT_STATUSES`, `SUBSCRIPTION_PLAN_TIERS`, `NOTIFICATION_CHANNELS`, `DEFAULT_CURRENCY = 'INR'`, OTP limits).
  - `libs/types` (`@org/types`) — `ApiSuccessResponse<T>`, `ApiErrorResponse`, `AuthenticatedIdentity`, `DeviceSessionSummary`, `GeoPoint`, and domain summary interfaces.
  - `libs/env` (`@org/env`) — Zod-validated `getServerEnv()`, `getPublicEnv()`, and `buildCorsConfig()` (rejects `*` wildcard CORS with credentials; allows custom headers `X-App-Id`, `X-App-Version`, `X-Device-Id`, `X-Device-Name`, `X-Device-Type`, `X-Idempotency-Key`, `X-Request-Id`).
  - `libs/utils` (`@org/utils`) — `normalizePhoneNumber` (10-digit defaults to `+91`), `generatePlaceholderEmail`, `isPlaceholderEmail`, `formatCurrency` (`en-IN`/`INR`), `roundMoney`, `haversineDistanceKm`, `normalizePagination`, `slugify`, `generateOrderNumber`.
  - `libs/validation` (`@org/validation`) — Zod schemas for auth/OTP, onboarding, brands/stores/staff, catalog/cart/orders, subscriptions, partners, rides, and discovery.
  - `libs/permissions` (`@org/permissions`) — Platform & merchant RBAC matrices and resource-level ownership/scoping assertions (`AuthorizationError`).
  - `libs/database` (`@org/database`) — Singleton `pg.Pool` + Drizzle ORM client (`getDb()`, `getDbPool()`, `closeDb()`) and 11 schema modules.
  - `libs/auth` (`@org/auth`) — Better Auth server (`getAuthServer()`), React client (`createAppAuthClient()`), and `resolveAuthenticatedIdentity()`.
  - `libs/location` (`@org/location`) — `getBoundingBox`, `isWithinServiceRadius`, `estimateTravelMinutes`, `calculateRoadAdjustedDistanceKm` (default `1.25` road factor).
  - `libs/payments` (`@org/payments`) — `calculateCommissionBreakdown`, `verifyWebhookSignature` (HMAC-SHA256 with `timingSafeEqual`), `createMockOrProviderPaymentIntent` (`mock | stripe | razorpay`).
  - `libs/domain` (`@org/domain`) — Order/delivery/ride state machines, `calculateRideFare`, `isPartnerEligibleForDelivery`/`Ride`, `rankPartnerCandidates`.
  - `libs/api-client` (`@org/api-client`) — Fetch wrapper (`createApiClient`) prepending `/api`, sending `credentials: 'include'`, `x-app-id`, optional Bearer token and `x-device-id`.
- **E2E (`tools/e2e/*`)**: `web-admin-e2e`, `web-customer-e2e`, `web-merchant-e2e`, `web-driver-e2e`.

### Legacy / Non-Nx Directories

Directories such as `apps/admin`, `apps/customer-web`, `apps/merchant-web`, `apps/hub-web`, `apps/partner-web`, `apps/*-mobile`, `packages/api-client`, `packages/auth`, `packages/common`, `packages/env`, `packages/react-native-*`, and `services/*` are outside the Nx project graph (mostly leftover `node_modules`/`.next` or older scaffolding). Active development lives in `apps/api`, `apps/web/*`, `apps/mobile/*`, `libs/*`, `packages/ui/*`, `packages/notifications`, `database/`, `tests/`, and `tools/`.

## 2. Dependency Flow

```mermaid
flowchart TD
  web["apps/web/* (4 Next.js apps)"] --> uiWeb["@org/ui-web"]
  web --> apiClient["@org/api-client"]
  web --> auth["@org/auth"]
  web --> perms["@org/permissions"]

  mobile["apps/mobile/* (3 Expo apps)"] --> uiMobile["@org/ui-mobile"]

  api["apps/api (NestJS)"] --> auth
  api --> db["@org/database"]
  api --> domain["@org/domain"]
  api --> perms
  api --> valid["@org/validation"]
  api --> env["@org/env"]
  api --> notif["@org/notifications"]

  domain --> location["@org/location"]
  domain --> payments["@org/payments"]
  auth --> db
  auth --> notif
```

## 3. Domain Engines (`@org/domain`)

### State Machines

- **Orders (`ORDER_TRANSITIONS`)**:
  `created` → `payment_pending | confirmed | cancelled` → `merchant_accepted` → `preparing` → `ready_for_pickup` → `partner_assigned` → `picked_up` → `in_transit` → `delivered` → `refunded` (with `failed_delivery` recovery to `partner_assigned | cancelled | refunded`).
- **Delivery Jobs (`DELIVERY_JOB_TRANSITIONS`)**:
  `pending_assignment` → `offered` → `accepted` → `arrived_at_merchant` → `picked_up` → `arrived_at_customer` → `delivered | failed` (terminal: `delivered`, `failed`, `cancelled`).
- **Rides (`RIDE_TRANSITIONS`)**:
  `requested` → `searching_partner` → `partner_assigned` → `partner_arriving` → `partner_arrived` → `in_progress` → `completed` (with customer/partner/system cancellation paths).

### Fare & Partner Dispatch Math

- **Ride Fare (`calculateRideFare`)**:
  `totalFare = max(minimumFare, baseFare + distKm * perKmRate + max(1, durationMin) * perMinuteRate + waitingMin * waitingChargePerMin)`
  Commission and partner earnings are split via `calculateCommissionBreakdown(totalFare, platformCommissionPercent)`.
- **Partner Eligibility & Ranking**:
  - Delivery eligibility requires `isOnline`, `verificationStatus === 'approved'`, `'delivery'` capability, `activeRidesCount === 0`, `activeDeliveryJobsCount < maxConcurrentDeliveries`, and pickup within `serviceRadiusKm`.
  - Ride eligibility requires `activeRidesCount === 0 && activeDeliveryJobsCount === 0`.
  - `rankPartnerCandidates` scores candidates by `100 - distanceKm * 8 + ratingAverage * 5 - activeDeliveryJobsCount * 10`.
