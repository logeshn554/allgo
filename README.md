# AllGo Platform

AllGo (`@org/source`) is a multi-sided hyperlocal commerce, food/home-kitchen delivery, and ride-hailing platform built as an **Nx 24.1.0 + pnpm 11.25.0** TypeScript monorepo.

## Quick Start

### Prerequisites

- **Node.js 24+** and **pnpm 11.25+**
- **PostgreSQL** (default connection in `.env.example`: `postgresql://postgres:postgres@localhost:5432/allgo_platform`)
- **Redis** (optional/configured via `REDIS_URL`)

### Setup & Run

1. Copy `.env.example` to `.env` and configure `DATABASE_URL` and `BETTER_AUTH_SECRET` (minimum 32 characters).
2. Install dependencies:
   ```sh
   pnpm install
   ```
3. Push/migrate database schema and seed reference data (`merchant_business_types`, `merchant_plans`, `ride_categories`):
   ```sh
   pnpm drizzle-kit push
   pnpm tsx database/seeds/seed.ts
   ```
4. Start backend API + all 4 web apps in parallel:
   ```sh
   pnpm dev
   ```

## Applications & Ports

| App                | Nx Project        | Stack                                     | Default Port | Path                   |
| ------------------ | ----------------- | ----------------------------------------- | ------------ | ---------------------- |
| Backend API        | `api`             | NestJS 12, Drizzle ORM, Better Auth       | `3000`       | `apps/api`             |
| Admin Console      | `web-admin`       | Next.js 16, HeroUI v3                     | `3100`       | `apps/web/admin`       |
| Customer Web       | `web-customer`    | Next.js 16, HeroUI v3                     | `3101`       | `apps/web/customer`    |
| Merchant Web       | `web-merchant`    | Next.js 16, HeroUI v3                     | `3102`       | `apps/web/merchant`    |
| Driver/Partner Web | `web-driver`      | Next.js 16, HeroUI v3                     | `3103`       | `apps/web/driver`      |
| Customer Mobile    | `mobile-customer` | Expo 58, React Native 0.85, HeroUI Native | Metro        | `apps/mobile/customer` |
| Merchant Mobile    | `mobile-merchant` | Expo 58, React Native 0.85, HeroUI Native | Metro        | `apps/mobile/merchant` |
| Driver Mobile      | `mobile-driver`   | Expo 58, React Native 0.85, HeroUI Native | Metro        | `apps/mobile/driver`   |

## Common Commands

```sh
# Development
pnpm dev                  # Run API + all 4 web apps
pnpm dev:api              # Run NestJS API only
pnpm dev:web              # Run all 4 web apps
pnpm dev:mobile:customer  # Start Expo customer app

# Quality & Verification
pnpm check                # format:check && sync:check && lint && typecheck
pnpm lint                 # Run oxlint across workspace
pnpm typecheck            # TypeScript project-reference checks
pnpm vitest run           # Run unit tests (tests/platform.spec.ts)
pnpm e2e                  # Run Playwright E2E suites (tools/e2e/*)
pnpm build                # Build API and all web apps
```

## Documentation Index

- **[Architecture & Workspace Map](docs/architecture.md)** — Nx project graph, shared libraries (`libs/*`, `packages/*`), environment config, and domain engines.
- **[Backend API Reference](docs/backend-api.md)** — NestJS bootstrap, middleware, guards, validation, and all 12 feature modules & endpoints.
- **[Database, Auth & Permissions](docs/database-and-auth.md)** — Drizzle PostgreSQL schema, Better Auth configuration, session/device tracking, and RBAC/ABAC matrices.
- **[Web, Mobile & Testing](docs/frontend-and-mobile.md)** — Next.js apps, HeroUI v3 design system (`DESIGN.md`), Expo mobile apps, Vitest, Playwright, and CI.
- **[Implementation Log & Status](docs/implementation-log.md)** — Living record of completed work, known gaps, and the update workflow for future changes.
