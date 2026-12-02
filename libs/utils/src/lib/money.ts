import { DEFAULT_CURRENCY, DEFAULT_LOCALE } from '@org/constants';
import type { CurrencyCode, LocaleCode } from '@org/types';

export function centsToDecimal(cents: number): number {
  return cents / 100;
}

export function decimalToCents(amount: number): number {
  return Math.round(amount * 100);
}

export function formatCents(
  cents: number,
  currency: CurrencyCode = DEFAULT_CURRENCY,
  locale: LocaleCode = DEFAULT_LOCALE,
): string {
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
  }).format(centsToDecimal(cents));
}

export function calculatePercentageCents(cents: number, percentage: number): number {
  return Math.round((cents * percentage) / 100);
}
