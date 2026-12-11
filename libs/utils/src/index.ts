import { DEFAULT_CURRENCY } from '@org/constants';
import type { GeoPoint, PaginationMeta, PaginationParams } from '@org/types';

export function normalizePhoneNumber(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length >= 10) {
    return digits.slice(-10);
  }
  return digits;
}

export function formatCurrency(
  amount: number | string,
  currency: string = DEFAULT_CURRENCY,
  locale = 'en-IN',
): string {
  const num = typeof amount === 'string' ? Number.parseFloat(amount) : amount;
  if (Number.isNaN(num)) {
    return `${currency} 0.00`;
  }
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
}

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function toMoneyString(value: number): string {
  return roundMoney(value).toFixed(2);
}

/**
 * Parse a non-negative decimal INR string into integer paise using exact decimal-string arithmetic.
 * Extra fractional digits beyond 2 decimal places are rounded half-up (3rd digit >= 5 rounds up).
 * Throws `RangeError` on empty, malformed, negative, trailing-dot, or unsafe-integer inputs.
 */
export function parseDecimalStringToPaise(value: string): number {
  const raw = value.trim();
  if (!raw) {
    throw new RangeError('Monetary amount cannot be empty');
  }

  const match = /^(?:\+)?(\d+)(?:\.(\d+))?$/.exec(raw);
  if (!match) {
    throw new RangeError(`Malformed monetary decimal string: "${raw}"`);
  }

  const intPart = Number.parseInt(match[1] ?? '0', 10);
  if (!Number.isSafeInteger(intPart) || intPart > Math.floor(Number.MAX_SAFE_INTEGER / 100)) {
    throw new RangeError(`Monetary amount exceeds safe integer paise range: "${raw}"`);
  }

  const fracRaw = match[2] ?? '';
  const fracTwo = fracRaw.slice(0, 2).padEnd(2, '0');
  const thirdDigit = fracRaw.length > 2 ? Number.parseInt(fracRaw[2] ?? '0', 10) : 0;
  const paise = intPart * 100 + Number.parseInt(fracTwo, 10) + (thirdDigit >= 5 ? 1 : 0);

  if (!Number.isSafeInteger(paise)) {
    throw new RangeError(`Monetary amount exceeds safe integer paise range: "${raw}"`);
  }
  return paise;
}

export function paiseToRupees(paise: number): number {
  if (!Number.isSafeInteger(paise) || paise < 0) {
    throw new RangeError(`Invalid paise amount: ${String(paise)}`);
  }
  return Number((paise / 100).toFixed(2));
}

export function formatPaiseAsInr(paise: number): string {
  if (!Number.isSafeInteger(paise) || paise < 0) {
    throw new RangeError(`Invalid paise amount: ${String(paise)}`);
  }
  const rupees = Math.floor(paise / 100);
  const rem = String(paise % 100).padStart(2, '0');
  return `${rupees}.${rem}`;
}

const EARTH_RADIUS_KM = 6371;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function haversineDistanceKm(a: GeoPoint, b: GeoPoint): number {
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const lat1 = toRad(a.latitude);
  const lat2 = toRad(b.latitude);

  const sinDLat = Math.sin(dLat / 2);
  const sinDLon = Math.sin(dLon / 2);
  const h = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLon * sinDLon;
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  return Math.round(EARTH_RADIUS_KM * c * 100) / 100;
}

export function formatDistanceKm(distanceKm: number): string {
  if (distanceKm < 1) {
    return `${Math.round(distanceKm * 1000)} m`;
  }
  return `${distanceKm.toFixed(1)} km`;
}

export function normalizePagination(params: PaginationParams = {}): {
  page: number;
  limit: number;
  offset: number;
} {
  const page = Math.max(1, Math.floor(params.page ?? 1));
  const limit = Math.min(100, Math.max(1, Math.floor(params.limit ?? 20)));
  return {
    page,
    limit,
    offset: (page - 1) * limit,
  };
}

export function buildPaginationMeta(page: number, limit: number, total: number): PaginationMeta {
  return {
    page,
    limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  };
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function generateOrderNumber(prefix = 'ORD'): string {
  const timestamp = Date.now().toString(36).toUpperCase();
  const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `${prefix}-${timestamp}-${rand}`;
}

export function generatePlaceholderEmail(phoneNumber: string): string {
  const sanitized = phoneNumber.replace(/[^\d]/g, '');
  return `phone_${sanitized}@no-email.allgo.internal`;
}

export function isPlaceholderEmail(email: string): boolean {
  return email.endsWith('@no-email.allgo.internal');
}
