# Developer Conventions & Common Workflows

## Local Setup

```bash
cp .env.example .env
pnpm infra:up              # Start Postgres 17 + Redis 7
pnpm db:generate           # Generate Prisma Client into database/src/generated/prisma
pnpm db:migrate --name init
pnpm db:seed               # Run idempotent dev seed
pnpm nx serve api          # http://localhost:3333/api/health and /docs
```

## Adding a Domain Feature End-to-End

1. **Database (`database/`)**: Update `database/prisma/schema.prisma`, run `pnpm db:generate`, and create a migration (`pnpm db:migrate`).
2. **Types & Constants (`libs/types`, `libs/constants`)**: Add shared entity views, role/status constants, and error codes.
3. **Validation (`libs/validation`)**: Add Zod schemas in `libs/validation/src/lib/` and export them from `libs/validation/src/index.ts`.
4. **API (`apps/api`)**: Create DTO classes via `createZodDto(schema)` from `nestjs-zod`, use `@Roles(...)` / `@Public()` / `@CurrentUser()`, and verify Swagger at `/docs`.
5. **Client (`libs/api-client`)**: Export OpenAPI JSON (`pnpm openapi:export`) and update query keys in `libs/api-client/src/lib/query-keys.ts`.
6. **Verify**: Run `pnpm check` (`format:check`, `sync:check`, `boundaries:check`, `lint`, `typecheck`) and Vitest unit tests.
