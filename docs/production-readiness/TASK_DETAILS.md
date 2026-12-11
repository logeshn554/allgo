# AllGo — Task Details & Acceptance Criteria

## T10 — Rebuild `@org/ui-web` & Fix Web App Typecheck Failures
- **Goal:** Resolve missing `@org/ui-web` export errors (`MapPreview`, `detectCurrentLocation`, `resolveCoordinatesFromAddress`, etc.) across `apps/web/{customer,merchant,driver,admin}`.
- **Acceptance Criteria:** `pnpm exec tsc -b packages/ui/web/tsconfig.lib.json` succeeds and `tsc --noEmit` passes with `0` errors on `web/merchant`, `web/driver`, and `web/admin`.

## T11 — Fix `apps/web/customer` Dashboard Type Mismatches
- **Goal:** Fix `NearbyStore` vs `NearbyStoreSummary`, `CustomerAddress` vs `SavedAddressRow`, `AppSelectProps` (`selectedKey`), and missing `setReviewRating`/`setReviewComment` in `apps/web/customer`.
- **Acceptance Criteria:** `pnpm exec tsc -p apps/web/customer/tsconfig.json --noEmit` exits `0`.

## T12 — Execute Drizzle Migration Baseline Reconciliation on `/neondb`
- **Goal:** Record `0000`, complete & record `0001` (omitting pre-existing `rate_limit`), apply & record `0002` and `0003`, then record `0004` in `drizzle.__drizzle_migrations`.
- **Blocker:** Requires explicit user approval before modifying `/neondb` DDL/history.
- **Acceptance Criteria:** `pnpm exec drizzle-kit migrate` exits `0` with no pending migrations.

## T13 — Live PostgreSQL Transaction & Concurrency Integration Tests
- **Goal:** Verify `createOrder`, `createBundledOrder`, `initiateOrderPayment`, `PaymentsWebhookController`, and `clearSubmittedOrderCartLinesInTx` against real PostgreSQL locking and unique constraints.
- **Acceptance Criteria:** Integration suite passes against a live test PostgreSQL instance.

## T14 — Implement Live Stripe / Razorpay Payment Adapters
- **Goal:** Replace `UnsupportedPaymentProviderError` with real Stripe/Razorpay SDK initiation, idempotency keys, and webhook signature verification.
- **Blocker:** Requires live/sandbox gateway API keys and webhook secrets.

## T15 — Customer, Merchant, Driver & Admin E2E Verification
- **Goal:** Verify merchant order FSM, driver delivery FSM, admin moderation/refunds, and customer journeys against real API endpoints.

## T16 — Mobile Device / Emulator E2E Smoke Suite
- **Goal:** Verify Expo SecureStore, OTP login, single-store checkout, bundle checkout, and order tracking on Android/iOS emulator or device.

## T17 — CI/CD, Production Env Validation & Smoke Checklist
- **Goal:** Verify `pnpm check` (`format:check`, `sync:check`, `lint`, `typecheck`), production env validation (`NODE_ENV=production`), and deployment runbook.
