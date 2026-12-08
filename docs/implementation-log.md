# Implementation Log & Status

> [!IMPORTANT]
> **Maintenance Rule:** Whenever any feature, bugfix, migration, or refactor is completed, update this file under **Completed Changelog** (with date, summary, affected files, and verification) and update **Current Status & Known Gaps** if a gap was resolved or a new one was introduced.

---

## 1. Current Status Overview

| Area                                                  | Status               | Notes                                                                                              |
| ----------------------------------------------------- | -------------------- | -------------------------------------------------------------------------------------------------- |
| Shared Libs (`libs/*`, `packages/notifications`)      | Implemented & Tested | Core constants, types, env, utils, validation, permissions, location, payments, domain, api-client |
| Database Schema & Seed (`libs/database`, `database/`) | Implemented          | 11 schema modules, initial migration `0000_jazzy_mentor.sql`, idempotent `seed.ts`                 |
| Auth (`libs/auth`)                                    | Implemented          | Better Auth (Phone OTP, Admin, Organization, Bearer, rate limit, device session hooks)             |
| Backend API (`apps/api`)                              | Core Implemented     | 12 feature modules + uploads/media; see known backend gaps below                                   |
| Web Admin (`apps/web/admin`)                          | Implemented          | Full dashboard, users, merchants, partners, orders/rides, settings, devices, profile               |
| Web Customer / Merchant / Driver                      | Core Implemented     | Auth/onboarding + primary dashboard flows wired; secondary UX/edge flows pending                   |
| Mobile Apps (`apps/mobile/*`)                         | Scaffolded Only      | Expo Router + Uniwind + HeroUI Native navigation shells; no API/auth integration yet               |
| Unit Tests (`tests/platform.spec.ts`)                 | Implemented          | Vitest coverage for permissions, domain math/transitions, env/CORS, NestJS filter/guards           |
| E2E Tests (`tools/e2e/*`)                             | Starter Only         | Playwright configs + starter `Welcome` smoke tests                                                 |

---

## 2. Known Gaps & Pending Work

### Backend (`apps/api`)

- **Inventory reservation/deduction**: `OrdersController.createOrder` does not check/reserve/decrement `inventory` or log `inventory_movements`; `discountAmount` is hardcoded `'0.00'`.
- **Delivery completion validation**: `PartnersController.completeDeliveryJob` does not validate transitions via `canTransitionDeliveryJob` or insert `order_status_history` / `delivery_tracking_events`.
- **Ride trip lifecycle checks**: `RidesController.startTrip` does not verify `startPin` or trip status; `completeTrip` does not verify `in_progress` status and uses estimated distance/duration; `reportSafetyEvent` does not verify trip participation.
- **Address onboarding error & default flag**: `UsersController.createAddress` throws a plain `Error` (HTTP 500) instead of `BadRequestException` when onboarding is incomplete, and does not unset prior default addresses.
- **Invitation completion**: `AdminController.inviteAdmin` and `MerchantsController.inviteStaff` persist invitation rows without sending email/SMS notifications or providing accept-invitation endpoints.
- **Unwired schema tables**: No endpoints yet for `merchant_verification_documents`, `business_hours`, `service_areas`, `catalog_categories`, `product_variants`, `menus`/`menu_items`, `product_images`, `offers`, `promotions`, `merchant_content`, `merchant_announcements`, `refunds`, `customer_reviews`, `partner_documents`, `partner_payouts`, `partner_ratings`, `ride_quotes`, or cart item update/delete.

### Web Apps (`apps/web/*`)

- **Hardcoded coordinates**: Customer onboarding, merchant onboarding, driver vehicle registration, and customer ride estimation hardcode Bengaluru coordinates (`12.9716, 77.5946`).
- **Customer (`web-customer`)**: Lacks a persistent cart drawer with quantity controls and an active ride status/tracking view; `onSignOut` clears local state instead of redirecting to `/login`.
- **Merchant (`web-merchant`)**: Catalog tab only supports adding items (no list/edit/delete); switching `selectedStoreId` does not re-fetch store orders; unapproved merchants are not blocked from `/dashboard`.
- **Driver (`web-driver`)**: `document-verification` has no file upload UI; dashboard has no post-accept active delivery/ride progression; unapproved partners are not blocked from `/dashboard`.
- **Admin (`web-admin`)**: Several `AppButton` usages pass `isPending` instead of `isLoading`; users table fetches `?limit=100` with client-side pagination only; leftover `api/hello/route.ts` exists in all 4 web apps.

### Mobile Apps (`apps/mobile/*`)

- Wire `@org/api-client` and `@org/auth` into `mobile-customer`, `mobile-merchant`, and `mobile-driver` screens (currently `MobileHomePage` placeholders).

---

## 3. Completed Changelog

### 2026-12-08 — Shared Mobile UI Kit (`@org/ui-mobile`) & Expo App Migrations
- **Summary**: Fixed existing `@org/ui-mobile` components (`StoreCard`, `DeliveryJobCard`, `OrderStatusTimeline`, `DataTable`), built all primitives, navigation (`TabBarIcon`), and domain components (`feedback/`, `account/`, `onboarding/`, `orders/`, `delivery/`, `rides/`, `catalog/`, `money/`, `location/`), migrated all screens in `mobile-customer`, `mobile-driver`, and `mobile-merchant` away from `MobileHomePage` placeholders, and added the dev-only gallery route `apps/mobile/customer/src/app/__components.tsx`.
- **Verification**: `pnpm nx sync` and `tsc --noEmit` passed across `ui-mobile`, `mobile-customer`, `mobile-driver`, and `mobile-merchant`.

### 2026-12-08 — Full Codebase Documentation & Living Log Setup

- **Summary**: Audited the entire AllGo monorepo and created structured project documentation and a living implementation log.
- **Files Created/Updated**:
  - `README.md` (replaced Nx starter template with AllGo setup, ports, commands, and docs index)
  - `docs/architecture.md`
  - `docs/backend-api.md`
  - `docs/database-and-auth.md`
  - `docs/frontend-and-mobile.md`
  - `docs/implementation-log.md`
- **Verification**: Documentation verified against inspected source files across `apps/`, `libs/`, `packages/`, `database/`, `tests/`, and `tools/`.
