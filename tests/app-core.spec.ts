import { describe, expect, it } from 'vitest';
import { ORDER_STATUSES } from '@org/constants';
import {
  calculateCartSummary,
  formatRideEstimateSummary,
  getOrderStatusLabel,
  getOrderTimelineSteps,
} from '@org/app-core';

describe('@org/app-core view-models', () => {
  it('calculates cart totals with delivery, tax, and discount', () => {
    const summary = calculateCartSummary(
      [
        { id: '1', catalogItemId: 'c1', name: 'Dosa', unitPrice: 80, quantity: 2 },
        { id: '2', catalogItemId: 'c2', name: 'Coffee', unitPrice: 40, quantity: 1 },
      ],
      25,
      5,
      15,
    );
    expect(summary.subtotal).toBe(200);
    expect(summary.taxAmount).toBe(10);
    expect(summary.totalAmount).toBe(220);
  });

  it('builds order timeline steps and labels', () => {
    expect(getOrderStatusLabel(ORDER_STATUSES.PREPARING)).toBe('Preparing');
    const steps = getOrderTimelineSteps(ORDER_STATUSES.PREPARING);
    const current = steps.find((s) => s.current);
    expect(current?.status).toBe(ORDER_STATUSES.PREPARING);
    expect(steps[0]?.completed).toBe(true);
  });

  it('formats ride estimate summary', () => {
    const formatted = formatRideEstimateSummary({
      categoryId: 'cat-1',
      categoryName: 'Bike Taxi',
      vehicleType: 'motorcycle',
      distanceKm: 4.5,
      estimatedDurationMin: 12,
      baseFare: 15,
      distanceFare: 27,
      timeFare: 12,
      minimumFare: 25,
      platformCommission: 10.8,
      totalFare: 54,
      partnerEarnings: 43.2,
      currency: 'INR',
    });
    expect(formatted.title).toBe('Bike Taxi (motorcycle)');
    expect(formatted.etaLabel).toBe('12 min • 4.5 km');
  });
});
