# Agent Orientation — AllGo (`@org/source`)

## 1. Request Flow (UI → DB)

1. **Web (`apps/web/*`)**: Next.js App Router (`(auth)` & `(dashboard)` groups). `proxy.ts` checks session cookies (`allgo.session_token`); RSC layouts call `getServerIdentity()`. Client components use `createAppAuthClient` (`@org/auth/client`) for Better Auth (`/api/auth/*`) and `createApiClient` (`@org/api-client`) for `/api/*` with `credentials: 'include'` and `x-app-id`.
2. **Mobile (`apps/mobile/*`)**: Expo 56 / React Native 0.85. Uses Bearer tokens + `x-app-id` / `x-device-id` headers via `@org/api-client` (no browser cookies).
3. **API (`apps/api`)**: NestJS 12 (`bodyParser: false`). Better Auth handles `/api/auth*` first; all other routes go through `/api` prefix, `AuthGuard` (`resolveAuthenticatedIdentity` → `req.identity`), `@RequirePlatformPermission` / `@RequireAppAccess`, `ZodValidationPipe` (`@org/validation`), `ResponseEnvelopeInterceptor` (`{ success: true, data }`), and `GlobalExceptionFilter` (`{ success: false, error }`).
4. **Database (`@org/database`)**: Controllers call `getDb()` (Drizzle ORM over `pg.Pool`) directly against PostgreSQL.

## 2. Where Logic & UI Live (Shared-First)

| Need                                                  | Package / Lib                                     | Notes                                                                                                   |
| ----------------------------------------------------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Roles, statuses, `APP_IDS`, currency                  | `@org/constants`                                  | Canonical enums & constants                                                                             |
| Shared DTOs, `AuthenticatedIdentity`, component props | `@org/types`, `@org/app-core`                     | Platform-neutral TypeScript                                                                             |
| Request validation                                    | `@org/validation`                                 | Zod schemas (never inline in controllers)                                                               |
| RBAC & ownership guards                               | `@org/permissions`                                | `assertPlatformPermission`, `assertMerchantAccess`, `assertCustomerOwnership`, `assertPartnerOwnership` |
| State machines, fares, partner ranking                | `@org/domain`                                     | `ORDER_TRANSITIONS`, `DELIVERY_JOB_TRANSITIONS`, `RIDE_TRANSITIONS`, `calculateRideFare`                |
| Geo & radius math                                     | `@org/location`                                   | `getBoundingBox`, `isWithinServiceRadius`, `calculateRoadAdjustedDistanceKm`                            |
| Money & payment intents                               | `@org/payments`, `@org/utils`                     | `calculateCommissionBreakdown`, `verifyWebhookSignature`, `formatCurrency`                              |
| View-models, hooks, prop types, geo interface         | `@org/app-core`                                   | Platform-neutral React hooks & helpers shared by web & mobile                                           |
| Web UI components                                     | `@org/ui-web`                                     | HeroUI v3 + Tailwind 4 + `oklch` tokens + `appToast`                                                    |
| Mobile UI components                                  | `@org/ui-mobile`                                  | HeroUI Native + Uniwind; same component names/props as `@org/ui-web`                                    |
| Server-only (DB, SMS/Push, Server Env)                | `@org/database`, `@org/notifications`, `@org/env` | Never import from client/mobile code                                                                    |

## 3. Hard Rules

- No hardcoded coordinates (`12.9716, 77.5946`); use real browser/device geolocation + `@org/location`.
- No plain `Error` for client mistakes in controllers; use Nest HTTP exceptions or `AuthorizationError`.
- No inline copies of shared UI components; apps only compose.
- Always run `pnpm check` (`format:check && sync:check && lint && typecheck`) and `pnpm vitest run` before merging.
