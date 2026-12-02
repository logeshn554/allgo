export const PRISMA_ERROR_CODES = {
  UNIQUE_CONSTRAINT: 'P2002',
  FOREIGN_KEY_CONSTRAINT: 'P2003',
  RECORD_NOT_FOUND: 'P2025',
} as const;

export interface PrismaKnownErrorLike {
  code: string;
  meta?: Record<string, unknown>;
  message: string;
}

export function isPrismaKnownError(error: unknown, code?: string): error is PrismaKnownErrorLike {
  if (!error || typeof error !== 'object') {
    return false;
  }
  const candidate = error as Partial<PrismaKnownErrorLike>;
  if (typeof candidate.code !== 'string' || !candidate.code.startsWith('P')) {
    return false;
  }
  return code ? candidate.code === code : true;
}

export function getPrismaConflictTarget(error: PrismaKnownErrorLike): string | undefined {
  const target = error.meta?.['target'];
  if (Array.isArray(target) && target.length > 0) {
    return target.map(String).join(', ');
  }
  if (typeof target === 'string' && target.length > 0) {
    return target;
  }
  return undefined;
}
