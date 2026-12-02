# Allgo Monorepo Architecture

## Top-Level Directory Layout

- `apps/` — Deployable applications:
  - `apps/api` (`@org/api`): NestJS 12 modular monolith API + Swagger + Terminus health checks.
  - `apps/web/{admin,customer,driver,merchant}`: Next.js 16 web applications.
  - `apps/mobile/{customer,driver,merchant}`: Expo 56 / React Native mobile applications.
- `packages/` — Platform UI component packages only:
  - `packages/ui/web` (`@org/ui-web`): HeroUI v3 web wrappers.
  - `packages/ui/mobile` (`@org/ui-mobile`): HeroUI Native + Uniwind mobile wrappers.
- `libs/` — Universal shared libraries (platform-agnostic):
  - `libs/types` (`@org/types`): Pure TypeScript contracts and API envelopes.
  - `libs/constants` (`@org/constants`): Roles, order state transitions, error codes, queues, locales.
  - `libs/validation` (`@org/validation`): Shared Zod schemas and inferred DTO input types.
  - `libs/utils` (`@org/utils`): Integer-cent money math, date formatting, string helpers, pagination.
  - `libs/api-client` (`@org/api-client`): Typed `openapi-fetch` client and TanStack Query key factories.
- `database/` (`@org/database`): Prisma 7 schema, PostgreSQL adapter (`PrismaPg`), migrations, seed, `PrismaService`, and `DatabaseModule`.
- `infra/`: Docker Compose (`postgres:17` + `redis:7-alpine`) and local environment instructions.
- `tools/`: Playwright E2E apps (`tools/e2e/*`), boundary/OpenAPI scripts (`tools/scripts/*`), and scaffolding helpers (`tools/generators/*`).
- `docs/`: Architecture and developer workflow documentation.

## Dependency Rules

Enforced by `pnpm boundaries:check` (`tools/scripts/check-boundaries.mjs`):

1. `scope:shared` (`libs/*`) may only depend on `scope:shared`.
2. `scope:web` may depend on `scope:shared` and `scope:web` — never `scope:mobile` or `scope:api` (`@org/database`).
3. `scope:mobile` may depend on `scope:shared` and `scope:mobile` — never `scope:web` or `scope:api` (`@org/database`).
4. `scope:api` (`apps/api`, `database/`) may depend on `scope:shared` and `scope:api`.
5. `type:types` -> `type:constants` -> `type:validation` / `type:utils` -> `type:api-client` remains strictly acyclic.
