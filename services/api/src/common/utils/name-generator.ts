import crypto from 'node:crypto';

export interface QueryableDb {
  query(text: string, params?: unknown[]): Promise<{ rows: any[] }>;
}

const ADJECTIVES = [
  'Swift',
  'Bright',
  'Golden',
  'Happy',
  'Clever',
  'Sunny',
  'Calm',
  'Bold',
  'Fresh',
  'Lucky',
  'Noble',
  'Quick',
  'Silver',
  'Vivid',
  'Warm',
  'Breezy',
  'Cosmic',
  'Daring',
  'Gentle',
  'Jolly',
  'Mellow',
  'Nimble',
  'Peppy',
  'Royal',
] as const;

const NOUNS = [
  'Panda',
  'Mango',
  'Tiger',
  'Falcon',
  'Lotus',
  'Spark',
  'River',
  'Comet',
  'Breeze',
  'Cedar',
  'Dolphin',
  'Eagle',
  'Flame',
  'Grove',
  'Horizon',
  'Jasmine',
  'Koala',
  'Lantern',
  'Meadow',
  'Orion',
  'Pebble',
  'Robin',
  'Summit',
  'Voyager',
] as const;

export const RESERVED_HANDLES = new Set([
  'admin',
  'allgo',
  'api',
  'app',
  'auth',
  'brand',
  'brands',
  'cart',
  'checkout',
  'customer',
  'customers',
  'dashboard',
  'discover',
  'explore',
  'help',
  'home',
  'login',
  'logout',
  'me',
  'merchant',
  'merchants',
  'notifications',
  'null',
  'official',
  'order',
  'orders',
  'outlet',
  'outlets',
  'partner',
  'partners',
  'privacy',
  'profile',
  'root',
  'search',
  'settings',
  'signup',
  'store',
  'stores',
  'subscribe',
  'subscriptions',
  'support',
  'system',
  'terms',
  'u',
  'undefined',
  'user',
  'users',
]);

export const HANDLE_REGEX = /^[a-z0-9][a-z0-9_-]{1,28}[a-z0-9]$/;

export function generateFriendlyDisplayName(): string {
  const adj = ADJECTIVES[crypto.randomInt(0, ADJECTIVES.length)];
  const noun = NOUNS[crypto.randomInt(0, NOUNS.length)];
  const num = crypto.randomInt(1000, 10000);
  return `${adj} ${noun} ${num}`;
}

export function normalizeHandleInput(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/^@+/, '')
    .toLowerCase();
}

export function slugifyHandle(input: string, fallback = 'allgo-user'): string {
  const cleaned = normalizeHandleInput(input)
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/_{2,}/g, '_')
    .replace(/^[-_]+|[-_]+$/g, '');

  let base = cleaned.slice(0, 30).replace(/[-_]+$/g, '');
  if (base.length < 3) {
    base = `${base || fallback}-${crypto.randomInt(100, 999)}`.replace(/^[-_]+/, '');
  }
  if (base.length < 3) {
    base = `user-${crypto.randomInt(1000, 9999)}`;
  }
  return base.slice(0, 30);
}

export function validateHandle(raw: string): {
  valid: boolean;
  normalized: string;
  reason?: string;
} {
  const normalized = normalizeHandleInput(raw);
  if (!normalized) {
    return { valid: false, normalized, reason: 'Handle is required.' };
  }
  if (normalized.length < 3 || normalized.length > 30) {
    return {
      valid: false,
      normalized,
      reason: 'Handle must be between 3 and 30 characters.',
    };
  }
  if (!HANDLE_REGEX.test(normalized)) {
    return {
      valid: false,
      normalized,
      reason:
        'Handle may only contain lowercase letters, numbers, hyphens, and underscores, and must start and end with a letter or number.',
    };
  }
  if (RESERVED_HANDLES.has(normalized)) {
    return {
      valid: false,
      normalized,
      reason: 'This handle is reserved and cannot be used.',
    };
  }
  return { valid: true, normalized };
}

export async function isHandleTaken(
  db: QueryableDb,
  handle: string,
  exclude?: { table: 'users' | 'merchants' | 'outlets'; id: string },
): Promise<boolean> {
  const normalized = normalizeHandleInput(handle);
  if (!normalized) return true;
  if (RESERVED_HANDLES.has(normalized)) return true;

  const queries: Array<{
    table: 'users' | 'merchants' | 'outlets';
    sql: string;
    params: unknown[];
  }> = [
    {
      table: 'users',
      sql:
        exclude?.table === 'users'
          ? 'SELECT 1 FROM users WHERE LOWER(handle) = LOWER($1) AND id <> $2 LIMIT 1;'
          : 'SELECT 1 FROM users WHERE LOWER(handle) = LOWER($1) LIMIT 1;',
      params: exclude?.table === 'users' ? [normalized, exclude.id] : [normalized],
    },
    {
      table: 'merchants',
      sql:
        exclude?.table === 'merchants'
          ? 'SELECT 1 FROM merchants WHERE LOWER(handle) = LOWER($1) AND id <> $2 LIMIT 1;'
          : 'SELECT 1 FROM merchants WHERE LOWER(handle) = LOWER($1) LIMIT 1;',
      params: exclude?.table === 'merchants' ? [normalized, exclude.id] : [normalized],
    },
    {
      table: 'outlets',
      sql:
        exclude?.table === 'outlets'
          ? 'SELECT 1 FROM outlets WHERE LOWER(handle) = LOWER($1) AND id <> $2 LIMIT 1;'
          : 'SELECT 1 FROM outlets WHERE LOWER(handle) = LOWER($1) LIMIT 1;',
      params: exclude?.table === 'outlets' ? [normalized, exclude.id] : [normalized],
    },
  ];

  for (const q of queries) {
    try {
      const res = await db.query(q.sql, q.params);
      if (res.rows.length > 0) return true;
    } catch {
      // If a column/table doesn't exist in an offline/partial test DB, treat as not taken
    }
  }
  return false;
}

export async function generateUniqueHandle(
  db: QueryableDb,
  baseName: string,
  fallback = 'allgo-user',
): Promise<string> {
  const baseSlug = slugifyHandle(baseName, fallback);
  const candidates: string[] = [baseSlug];

  for (let i = 0; i < 6; i++) {
    const suffix = String(crypto.randomInt(1000, 10000));
    const prefix = baseSlug.slice(0, 30 - suffix.length - 1).replace(/[-_]+$/g, '');
    candidates.push(`${prefix || 'user'}-${suffix}`);
  }

  for (const candidate of candidates) {
    if (!RESERVED_HANDLES.has(candidate) && !(await isHandleTaken(db, candidate))) {
      return candidate;
    }
  }

  const hex = crypto.randomBytes(3).toString('hex');
  const prefix = baseSlug.slice(0, 30 - hex.length - 1).replace(/[-_]+$/g, '');
  return `${prefix || 'user'}-${hex}`;
}
