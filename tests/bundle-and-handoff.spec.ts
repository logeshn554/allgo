import { RIDE_STATUSES } from '@org/constants';
import {
  calculateBundledDeliveryFee,
  canTransitionRideStatus,
  isRideHandoffWindowActive,
  sequenceBundlePickupStops,
} from '@org/domain';
import { describe, expect, it } from 'vitest';

describe('All-in-One Bundled Delivery & 3-Min Ride Handoff', () => {
  it('orders grocery pickups before hot food/home_food pickups', () => {
    const ordered = sequenceBundlePickupStops([
      {
        orderId: 'ord_food',
        storeId: 'store_food',
        storeName: 'Spice Kitchen',
        orderType: 'food',
        location: { latitude: 12.9716, longitude: 77.5946 },
      },
      {
        orderId: 'ord_grocery',
        storeId: 'store_grocery',
        storeName: 'Fresh Mart',
        orderType: 'grocery',
        location: { latitude: 12.975, longitude: 77.599 },
      },
    ]);

    expect(ordered[0].orderType).toBe('grocery');
    expect(ordered[1].orderType).toBe('food');
  });

  it('computes a single bundled delivery fee with multi-stop surcharge', () => {
    const result = calculateBundledDeliveryFee(
      [
        { latitude: 12.9716, longitude: 77.5946 },
        { latitude: 12.975, longitude: 77.599 },
      ],
      { latitude: 12.98, longitude: 77.605 },
    );

    expect(result.routeDistanceKm).toBeGreaterThan(0);
    expect(result.deliveryFee).toBeGreaterThanOrEqual(40); // 25 base min + 15 extra stop
  });

  it('validates the 3-minute post-delivery ride handoff window', () => {
    const deliveredAt = new Date('2026-12-10T10:00:00Z');
    const expiresAt = new Date(deliveredAt.getTime() + 180 * 1000);

    expect(isRideHandoffWindowActive(expiresAt, new Date('2026-12-10T10:02:59Z'))).toBe(true);
    expect(isRideHandoffWindowActive(expiresAt, new Date('2026-12-10T10:03:01Z'))).toBe(false);
    expect(isRideHandoffWindowActive(null)).toBe(false);
  });

  it('supports HANDOFF_OFFERED transitions to PARTNER_ASSIGNED or SEARCHING_PARTNER', () => {
    expect(
      canTransitionRideStatus(RIDE_STATUSES.HANDOFF_OFFERED, RIDE_STATUSES.PARTNER_ASSIGNED),
    ).toBe(true);
    expect(
      canTransitionRideStatus(RIDE_STATUSES.HANDOFF_OFFERED, RIDE_STATUSES.SEARCHING_PARTNER),
    ).toBe(true);
    expect(canTransitionRideStatus(RIDE_STATUSES.HANDOFF_OFFERED, RIDE_STATUSES.COMPLETED)).toBe(
      false,
    );
  });
});
