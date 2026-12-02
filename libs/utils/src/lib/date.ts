import { format, formatDistanceToNow, isAfter, parseISO } from 'date-fns';

function toDate(value: Date | string): Date {
  return typeof value === 'string' ? parseISO(value) : value;
}

export function formatIsoDate(value: Date | string, pattern = 'yyyy-MM-dd'): string {
  return format(toDate(value), pattern);
}

export function formatRelativeTime(value: Date | string, now: Date = new Date()): string {
  const date = toDate(value);
  if (date.getTime() === now.getTime()) {
    return 'just now';
  }
  return formatDistanceToNow(date, { addSuffix: true });
}

export function isExpired(expiresAt: Date | string, now: Date = new Date()): boolean {
  return isAfter(now, toDate(expiresAt));
}
