# Local Infrastructure

- `pnpm infra:up`: Starts PostgreSQL 17 (`localhost:5432`) and Redis 7 (`localhost:6379`).
- `pnpm db:up`: Starts PostgreSQL only.
- `pnpm infra:down`: Stops all containers (preserves `pgdata` and `redisdata` volumes).
