import { describe, expect, it } from 'vitest';
import {
  buildPaginationMeta,
  calculateMarketplaceFundSplit,
  calculateOrderPricing,
  calculatePercentageCents,
  centsToDecimal,
  decimalToCents,
  formatCents,
  formatIsoDate,
  invariant,
  isExpired,
  maskEmail,
  maskPhone,
  normalizePagination,
  omit,
  pick,
  slugify,
  truncate,
} from '../index';

describe('@org/utils', () => {
  it('handles integer-cent currency conversions and formatting', () => {
    expect(centsToDecimal(1299)).toBe(12.99);
    expect(decimalToCents(12.995)).toBe(1300);
    expect(calculatePercentageCents(1000, 15)).toBe(150);
    expect(formatCents(1299, 'USD', 'en')).toContain('12.99');
  });

  it('formats dates and checks expiration', () => {
    expect(formatIsoDate('2026-12-02T10:00:00.000Z')).toBe('2026-12-02');
    expect(isExpired('2020-01-01T00:00:00.000Z', new Date('2026-01-01T00:00:00.000Z'))).toBe(true);
    expect(isExpired('2030-01-01T00:00:00.000Z', new Date('2026-01-01T00:00:00.000Z'))).toBe(false);
  });

  it('normalizes strings and masks PII', () => {
    expect(slugify('  Fresh Burger & Fries! ')).toBe('fresh-burger-fries');
    expect(truncate('Hello World', 8)).toBe('Hello...');
    expect(maskEmail('alice@example.com')).toBe('al***@example.com');
    expect(maskPhone('+15551234567')).toBe('********4567');
  });

  it('computes pagination bounds and metadata', () => {
    expect(normalizePagination({ page: 0, limit: 500 })).toEqual({ page: 1, limit: 100, skip: 0 });
    expect(normalizePagination({ page: 3, limit: 20 })).toEqual({ page: 3, limit: 20, skip: 40 });
    expect(buildPaginationMeta(45, 2, 20)).toEqual({
      page: 2,
      limit: 20,
      total: 45,
      totalPages: 3,
      hasNextPage: true,
      hasPreviousPage: true,
    });
  });

  it('supports invariant, pick, and omit', () => {
    expect(() => invariant(false, 'Broken invariant')).toThrow('Broken invariant');
    expect(pick({ a: 1, b: 2, c: 3 }, ['a', 'c'])).toEqual({ a: 1, c: 3 });
    expect(omit({ a: 1, b: 2, c: 3 }, ['b'])).toEqual({ a: 1, c: 3 });
  });

  it('computes authoritative order pricing and marketplace fund splits', () => {
    const pricing = calculateOrderPricing({
      items: [{ productId: 'p1', quantity: 2 }],
      products: new Map([
        [
          'p1',
          { id: 'p1', name: 'Burger', priceCents: 1000, taxRatePercent: 5, isAvailable: true },
        ],
      ]),
      deliveryFeeCents: 500,
      packagingFeeCents: 100,
    });

    expect(pricing.itemsSubtotalCents).toBe(2000);
    expect(pricing.taxAmountCents).toBe(100);
    expect(pricing.finalTotalCents).toBe(2700);

    const split = calculateMarketplaceFundSplit({
      orderId: 'ord-1',
      grossAmountCents: 2600,
      merchantSubAccountId: 'acct_m1',
      driverSubAccountId: 'acct_d1',
      packagingFeeCents: 100,
      deliveryFeeCents: 500,
      merchantCommissionPercent: 15,
      driverCommissionPercent: 80,
    });

    expect(split.merchantPayoutCents).toBe(1800);
    expect(split.driverPayoutCents).toBe(400);
    expect(split.platformTakeCents).toBe(400);
  });
});
