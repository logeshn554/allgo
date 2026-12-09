export type OutboxHttpMethod = 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface OutboxRow {
  id: string;
  user_id: string;
  endpoint: string;
  method: OutboxHttpMethod;
  payload: string;
  idempotency_key: string;
  attempts: number;
  next_retry_at: number;
  created_at: number;
}

export interface OutboxDatabase {
  execAsync(source: string): Promise<void>;
  runAsync(
    source: string,
    ...params: (string | number | null)[]
  ): Promise<{ changes: number }>;
  getAllAsync<T>(
    source: string,
    ...params: (string | number | null)[]
  ): Promise<T[]>;
}

const MAX_ATTEMPTS = 5;
const BASE_BACKOFF_MS = 2000;
const MAX_BACKOFF_MS = 60000;

export async function initOutboxSchema(db: OutboxDatabase): Promise<void> {
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS offline_outbox (
      id TEXT PRIMARY KEY NOT NULL,
      user_id TEXT NOT NULL,
      endpoint TEXT NOT NULL,
      method TEXT NOT NULL,
      payload TEXT NOT NULL,
      idempotency_key TEXT NOT NULL UNIQUE,
      attempts INTEGER NOT NULL DEFAULT 0,
      next_retry_at INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_offline_outbox_user_retry
      ON offline_outbox (user_id, next_retry_at);
  `);
}

export async function enqueueOutboxItem(
  db: OutboxDatabase,
  item: {
    id: string;
    userId: string;
    endpoint: string;
    method: OutboxHttpMethod;
    payload: unknown;
    idempotencyKey: string;
  },
): Promise<void> {
  const now = Date.now();
  await db.runAsync(
    `INSERT OR IGNORE INTO offline_outbox
      (id, user_id, endpoint, method, payload, idempotency_key, attempts, next_retry_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 0, 0, ?)`,
    item.id,
    item.userId,
    item.endpoint,
    item.method,
    JSON.stringify(item.payload),
    item.idempotencyKey,
    now,
  );
}

export async function getPendingOutboxItems(
  db: OutboxDatabase,
  userId: string,
  now: number = Date.now(),
): Promise<OutboxRow[]> {
  return db.getAllAsync<OutboxRow>(
    `SELECT id, user_id, endpoint, method, payload, idempotency_key, attempts, next_retry_at, created_at
     FROM offline_outbox
     WHERE user_id = ? AND attempts < ? AND next_retry_at <= ?
     ORDER BY created_at ASC`,
    userId,
    MAX_ATTEMPTS,
    now,
  );
}

export async function markOutboxFailure(
  db: OutboxDatabase,
  userId: string,
  id: string,
  currentAttempts: number,
  now: number = Date.now(),
): Promise<void> {
  const nextAttempts = currentAttempts + 1;
  const delay = Math.min(BASE_BACKOFF_MS * Math.pow(2, currentAttempts), MAX_BACKOFF_MS);
  await db.runAsync(
    `UPDATE offline_outbox
     SET attempts = ?, next_retry_at = ?
     WHERE user_id = ? AND id = ?`,
    nextAttempts,
    now + delay,
    userId,
    id,
  );
}

export async function removeOutboxItem(
  db: OutboxDatabase,
  userId: string,
  id: string,
): Promise<void> {
  await db.runAsync(
    `DELETE FROM offline_outbox WHERE user_id = ? AND id = ?`,
    userId,
    id,
  );
}

export async function clearUserOutbox(
  db: OutboxDatabase,
  userId: string,
): Promise<void> {
  await db.runAsync(`DELETE FROM offline_outbox WHERE user_id = ?`, userId);
}

export async function processUserOutbox(
  db: OutboxDatabase,
  userId: string,
  executor: (row: OutboxRow) => Promise<void>,
): Promise<{ succeeded: number; failed: number }> {
  const rows = await getPendingOutboxItems(db, userId);
  let succeeded = 0;
  let failed = 0;

  for (const row of rows) {
    try {
      await executor(row);
      await removeOutboxItem(db, userId, row.id);
      succeeded += 1;
    } catch {
      await markOutboxFailure(db, userId, row.id, row.attempts);
      failed += 1;
    }
  }

  return { succeeded, failed };
}
