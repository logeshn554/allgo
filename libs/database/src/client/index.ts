import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { getServerEnv } from '@org/env';
import * as schema from '../schema/index.js';

export type DatabaseSchema = typeof schema;
export type AppDatabase = NodePgDatabase<DatabaseSchema>;

let poolInstance: Pool | null = null;
let dbInstance: AppDatabase | null = null;

export function getDbPool(): Pool {
  if (!poolInstance) {
    const env = getServerEnv();
    poolInstance = new Pool({
      connectionString: env.DATABASE_URL,
      max: 20,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
    });
  }
  return poolInstance;
}

export function getDb(): AppDatabase {
  if (!dbInstance) {
    dbInstance = drizzle(getDbPool(), { schema });
  }
  return dbInstance;
}

export async function closeDb(): Promise<void> {
  if (poolInstance) {
    await poolInstance.end();
    poolInstance = null;
    dbInstance = null;
  }
}
