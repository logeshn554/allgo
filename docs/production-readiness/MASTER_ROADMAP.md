# AllGo — Master Production-Readiness Roadmap

## 1. Completed Tasks (Verified in Current Working Tree)

| ID | Task | Status | Verification Evidence |
| --- | --- | --- | --- |
| T1 | Payment Provider Safety | Complete (Mocked) | `libs/env/src/index.ts`, `libs/payments/src/index.ts`; rejects `mock` in prod & unsupported `stripe`/`razorpay` |
| T2 | Order Tx, Idempotency & Cart Snapshot | Complete (Mocked) | `apps/api/src/orders/orders.controller.ts`, `0004_cart_item_versioned_snapshot.sql`; `cartItems.version` + `orderItems` snapshot |
| T3 | Bundle Checkout Quote Endpoint | Complete (Mocked) | `POST /orders/bundle/quote`, `calculateBundleOrderPricing` in `libs/domain/src/index.ts`, `bundle/index.tsx` |
| T4 | Single Checkout Hardening | Complete (Mocked) | Persisted-cart `POST /orders/quote`, `409 PRICE_CHANGED` pre-tx check, `checkout/index.tsx` explicit acceptance |
| T5 | Bundle Checkout Hardening | Complete (Mocked) | `expectedTotalAmount` + `409 PRICE_CHANGED` in `createBundledOrder`, `bundle/index.tsx` re-acceptance & safe `clearCachedStoreCart` |
| T6 | Rides API TypeScript Fixes | Complete | `apps/api/src/rides/rides.controller.ts` (`tsc -p apps/api/tsconfig.app.json --noEmit` exit `0`) |
| T7 | Baseline Commerce Mock Reconciliation | Complete (Mocked) | `tests/commerce.spec.ts` (`57/57` passing) |
| T8 | Full Vitest & Mobile Typecheck Sweep | Complete (Mocked) | `pnpm vitest run` (`7` files, `111/111` passing), `tsc --noEmit` on `api`, `mobile/customer`, `mobile/driver`, `mobile/merchant` exit `0` |
| T9 | Oxlint Sweep on `orders.controller.ts` | Complete | `pnpm exec oxlint apps/api/src/orders/orders.controller.ts` (`0` errors, `0` warnings, exit `0`) |

## 2. Remaining Dependency-Ordered Tasks

### Phase A — Web Typechecks & Dashboard Alignment
- **T10 — Rebuild `@org/ui-web` & Fix Web App Typecheck Failures** (Priority: P0, Depends on: None)
- **T11 — Fix `apps/web/customer` Dashboard Type Mismatches** (Priority: P0, Depends on: T10)

### Phase B — Database & Migration Integrity
- **T12 — Execute Drizzle Migration Baseline Reconciliation on `/neondb`** (Priority: P0, Depends on: Explicit User Approval)
- **T13 — Live PostgreSQL Transaction & Concurrency Integration Tests** (Priority: P0, Depends on: T12)

### Phase C — Payment Infrastructure
- **T14 — Implement Live Stripe / Razorpay Payment Adapters & Webhook Verification** (Priority: P1, Depends on: Live Gateway Credentials)

### Phase D — Verticals & Role Applications
- **T15 — Customer, Merchant, Driver & Admin E2E Verification** (Priority: P1, Depends on: T10, T11, T12)
- **T16 — Mobile Device / Emulator E2E Smoke Suite** (Priority: P2, Depends on: T12, T15)

### Phase E — Release Readiness
- **T17 — CI/CD, Production Env Validation & Smoke Checklist** (Priority: P2, Depends on: T10–T16)

## 3. Next Recommended Task

**T10 — Rebuild `@org/ui-web` & Fix Web App Typecheck Failures**: It is completely unblocked (requires no external credentials or DB approval) and immediately resolves the 4 web-app `tsc --noEmit` failures (`customer`, `merchant`, `driver`, `admin`).
