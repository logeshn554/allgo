import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  schema: './libs/database/src/schema/index.ts',
  out: './database/migrations',
  dialect: 'postgresql',
  dbCredentials: {
    url:
      process.env['DATABASE_URL'] || 'postgresql://postgres:postgres@localhost:5432/allgo_platform',
  },
  verbose: true,
  strict: true,
});
