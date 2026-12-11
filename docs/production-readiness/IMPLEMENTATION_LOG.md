# AllGo — Implementation Log

## Completed Prior to Master Mission

- **Phase 1.2 Task 1:** Payment provider safety (`libs/env/src/index.ts`, `libs/payments/src/index.ts`).
- **Phase 1.2 Task 2:** Order transaction safety, payment idempotency, `cartItems.version` + `orderItems` snapshot (`0004_cart_item_versioned_snapshot.sql`).
- **Phase 1.2 Task 3:** Bundle checkout quote endpoint (`POST /orders/bundle/quote`) & `calculateBundleOrderPricing`.
- **Phase 1.2 Task 4:** Single checkout hardening (persisted-cart quote, `409 PRICE_CHANGED` pre-transaction check, `checkout/index.tsx` hardening).

## Active Execution

### Phase 1.2 Task 5 — Bundle Checkout Hardening
- **Status:** Complete (Mocked DB tests)
- **Changes:** Added `expectedTotalAmount` to `createBundleOrderSchema` (`libs/validation/src/orders.ts`), `409 PRICE_CHANGED` pre-transaction check in `createBundledOrder` (`apps/api/src/orders/orders.controller.ts`), `PRICE_CHANGED` handling & safe `clearCachedStoreCart` in `apps/mobile/customer/src/app/bundle/index.tsx`, and regression test in `tests/commerce.spec.ts`.

### Task 6 — Rides API TypeScript Fixes
- **Status:** Complete
- **Changes:** Removed unused `inAppNotifications` import and replaced `customerProfiles.fullName` with `user.name` in `apps/api/src/rides/rides.controller.ts`. `pnpm exec tsc -p apps/api/tsconfig.app.json --noEmit` exited `0`.

### Task 7 — Baseline Commerce Test Mock Reconciliation
- **Status:** Complete (Mocked DB tests)
- **Changes:** Updated the 4 `HEAD` (`1264983`) outdated mock DBs in `tests/commerce.spec.ts` (`tx.delete`, `paymentStatus: 'captured'`, `db.transaction`). `tests/commerce.spec.ts` now passes `57/57`.

### Task 8 — Workspace Test & Typecheck Sweep
- **Status:** Complete
- **Results:** `pnpm vitest run` passed **`7` files, `111/111` tests** (exit `0`). `git diff --check` exited `0`.

### Remaining External / Approval-Gated Blockers
1. **Drizzle migration reconciliation** on `/neondb` (`0001` partial, `0002`/`0003` unapplied, `0004` applied) — awaiting explicit user approval to execute reconciliation plan.
2. **Stripe / Razorpay live payment adapters** — blocked on live gateway credentials & webhook secrets.
3. **Live PostgreSQL & device E2E testing** — current Vitest suites use mocked Drizzle DBs.
