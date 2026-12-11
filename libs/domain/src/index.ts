import {
  DEFAULT_CURRENCY,
  DELIVERY_JOB_STATUSES,
  ORDER_STATUSES,
  RIDE_STATUSES,
  type DeliveryJobStatus,
  type OrderStatus,
  type PartnerCapability,
  type RideStatus,
} from '@org/constants';
import { calculateCommissionBreakdown } from '@org/payments';
import type { FareEstimateResult, GeoPoint } from '@org/types';
import { haversineDistanceKm, roundMoney } from '@org/utils';

export const ORDER_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  [ORDER_STATUSES.CREATED]: [
    ORDER_STATUSES.PAYMENT_PENDING,
    ORDER_STATUSES.CONFIRMED,
    ORDER_STATUSES.CANCELLED,
  ],
  [ORDER_STATUSES.PAYMENT_PENDING]: [ORDER_STATUSES.CONFIRMED, ORDER_STATUSES.CANCELLED],
  [ORDER_STATUSES.CONFIRMED]: [ORDER_STATUSES.MERCHANT_ACCEPTED, ORDER_STATUSES.CANCELLED],
  [ORDER_STATUSES.MERCHANT_ACCEPTED]: [
    ORDER_STATUSES.PREPARING,
    ORDER_STATUSES.READY_FOR_PICKUP,
    ORDER_STATUSES.CANCELLED,
  ],
  [ORDER_STATUSES.PREPARING]: [ORDER_STATUSES.READY_FOR_PICKUP, ORDER_STATUSES.CANCELLED],
  [ORDER_STATUSES.READY_FOR_PICKUP]: [
    ORDER_STATUSES.PARTNER_ASSIGNED,
    ORDER_STATUSES.PICKED_UP,
    ORDER_STATUSES.CANCELLED,
  ],
  [ORDER_STATUSES.PARTNER_ASSIGNED]: [ORDER_STATUSES.PICKED_UP, ORDER_STATUSES.CANCELLED],
  [ORDER_STATUSES.PICKED_UP]: [
    ORDER_STATUSES.IN_TRANSIT,
    ORDER_STATUSES.DELIVERED,
    ORDER_STATUSES.FAILED_DELIVERY,
  ],
  [ORDER_STATUSES.IN_TRANSIT]: [ORDER_STATUSES.DELIVERED, ORDER_STATUSES.FAILED_DELIVERY],
  [ORDER_STATUSES.DELIVERED]: [ORDER_STATUSES.REFUNDED],
  [ORDER_STATUSES.FAILED_DELIVERY]: [
    ORDER_STATUSES.PARTNER_ASSIGNED,
    ORDER_STATUSES.CANCELLED,
    ORDER_STATUSES.REFUNDED,
  ],
  [ORDER_STATUSES.CANCELLED]: [ORDER_STATUSES.REFUNDED],
  [ORDER_STATUSES.REFUNDED]: [],
};

export function canTransitionOrderStatus(from: OrderStatus, to: OrderStatus): boolean {
  return ORDER_TRANSITIONS[from].includes(to);
}

export function assertOrderTransition(from: OrderStatus, to: OrderStatus): void {
  if (!canTransitionOrderStatus(from, to)) {
    throw new Error(`Invalid order transition from "${from}" to "${to}"`);
  }
}

export const DELIVERY_JOB_TRANSITIONS: Record<DeliveryJobStatus, readonly DeliveryJobStatus[]> = {
  [DELIVERY_JOB_STATUSES.PENDING_ASSIGNMENT]: [
    DELIVERY_JOB_STATUSES.OFFERED,
    DELIVERY_JOB_STATUSES.ACCEPTED,
    DELIVERY_JOB_STATUSES.CANCELLED,
  ],
  [DELIVERY_JOB_STATUSES.OFFERED]: [
    DELIVERY_JOB_STATUSES.ACCEPTED,
    DELIVERY_JOB_STATUSES.PENDING_ASSIGNMENT,
    DELIVERY_JOB_STATUSES.CANCELLED,
  ],
  [DELIVERY_JOB_STATUSES.ACCEPTED]: [
    DELIVERY_JOB_STATUSES.ARRIVED_AT_MERCHANT,
    DELIVERY_JOB_STATUSES.PICKED_UP,
    DELIVERY_JOB_STATUSES.CANCELLED,
  ],
  [DELIVERY_JOB_STATUSES.ARRIVED_AT_MERCHANT]: [
    DELIVERY_JOB_STATUSES.PICKED_UP,
    DELIVERY_JOB_STATUSES.CANCELLED,
  ],
  [DELIVERY_JOB_STATUSES.PICKED_UP]: [
    DELIVERY_JOB_STATUSES.ARRIVED_AT_CUSTOMER,
    DELIVERY_JOB_STATUSES.DELIVERED,
    DELIVERY_JOB_STATUSES.FAILED,
  ],
  [DELIVERY_JOB_STATUSES.ARRIVED_AT_CUSTOMER]: [
    DELIVERY_JOB_STATUSES.DELIVERED,
    DELIVERY_JOB_STATUSES.FAILED,
  ],
  [DELIVERY_JOB_STATUSES.DELIVERED]: [],
  [DELIVERY_JOB_STATUSES.FAILED]: [],
  [DELIVERY_JOB_STATUSES.CANCELLED]: [],
};

export function canTransitionDeliveryJob(from: DeliveryJobStatus, to: DeliveryJobStatus): boolean {
  return DELIVERY_JOB_TRANSITIONS[from].includes(to);
}

export const RIDE_TRANSITIONS: Record<RideStatus, readonly RideStatus[]> = {
  [RIDE_STATUSES.REQUESTED]: [
    RIDE_STATUSES.HANDOFF_OFFERED,
    RIDE_STATUSES.SEARCHING_PARTNER,
    RIDE_STATUSES.PARTNER_ASSIGNED,
    RIDE_STATUSES.CANCELLED_BY_CUSTOMER,
    RIDE_STATUSES.CANCELLED_BY_SYSTEM,
  ],
  [RIDE_STATUSES.HANDOFF_OFFERED]: [
    RIDE_STATUSES.PARTNER_ASSIGNED,
    RIDE_STATUSES.SEARCHING_PARTNER,
    RIDE_STATUSES.CANCELLED_BY_CUSTOMER,
    RIDE_STATUSES.CANCELLED_BY_SYSTEM,
  ],
  [RIDE_STATUSES.SEARCHING_PARTNER]: [
    RIDE_STATUSES.PARTNER_ASSIGNED,
    RIDE_STATUSES.CANCELLED_BY_CUSTOMER,
    RIDE_STATUSES.CANCELLED_BY_SYSTEM,
  ],
  [RIDE_STATUSES.PARTNER_ASSIGNED]: [
    RIDE_STATUSES.PARTNER_ARRIVING,
    RIDE_STATUSES.PARTNER_ARRIVED,
    RIDE_STATUSES.CANCELLED_BY_CUSTOMER,
    RIDE_STATUSES.CANCELLED_BY_PARTNER,
  ],
  [RIDE_STATUSES.PARTNER_ARRIVING]: [
    RIDE_STATUSES.PARTNER_ARRIVED,
    RIDE_STATUSES.CANCELLED_BY_CUSTOMER,
    RIDE_STATUSES.CANCELLED_BY_PARTNER,
  ],
  [RIDE_STATUSES.PARTNER_ARRIVED]: [
    RIDE_STATUSES.IN_PROGRESS,
    RIDE_STATUSES.CANCELLED_BY_CUSTOMER,
    RIDE_STATUSES.CANCELLED_BY_PARTNER,
  ],
  [RIDE_STATUSES.IN_PROGRESS]: [RIDE_STATUSES.COMPLETED, RIDE_STATUSES.CANCELLED_BY_SYSTEM],
  [RIDE_STATUSES.COMPLETED]: [],
  [RIDE_STATUSES.CANCELLED_BY_CUSTOMER]: [],
  [RIDE_STATUSES.CANCELLED_BY_PARTNER]: [],
  [RIDE_STATUSES.CANCELLED_BY_SYSTEM]: [],
};

export function canTransitionRideStatus(from: RideStatus, to: RideStatus): boolean {
  return RIDE_TRANSITIONS[from].includes(to);
}

/**
 * Sum road-segment distances across ordered GPS tracking points.
 */
export function calculateTrackedDistanceKm(points: readonly GeoPoint[]): number {
  if (points.length < 2) {
    return 0;
  }
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += haversineDistanceKm(points[i - 1], points[i]);
  }
  return Math.round(total * 100) / 100;
}

export interface RideFareConfig {
  categoryId: string;
  categoryName: string;
  vehicleType: string;
  baseFare: number;
  perKmRate: number;
  perMinuteRate: number;
  minimumFare: number;
  platformCommissionPercent: number;
  waitingChargePerMinute?: number;
  currency?: string;
}

export function calculateRideFare(
  config: RideFareConfig,
  distanceKm: number,
  durationMin: number,
  waitingMinutes = 0,
): FareEstimateResult {
  const safeDist = Math.max(0, distanceKm);
  const safeMin = Math.max(1, durationMin);
  const baseFare = roundMoney(config.baseFare);
  const distanceFare = roundMoney(safeDist * config.perKmRate);
  const timeFare = roundMoney(safeMin * config.perMinuteRate);
  const waitingFare = roundMoney(
    Math.max(0, waitingMinutes) * (config.waitingChargePerMinute ?? 0),
  );
  const rawTotal = baseFare + distanceFare + timeFare + waitingFare;
  const totalFare = roundMoney(Math.max(config.minimumFare, rawTotal));
  const breakdown = calculateCommissionBreakdown(totalFare, config.platformCommissionPercent);

  return {
    categoryId: config.categoryId,
    categoryName: config.categoryName,
    vehicleType: config.vehicleType,
    distanceKm: roundMoney(safeDist),
    estimatedDurationMin: Math.ceil(safeMin),
    baseFare,
    distanceFare,
    timeFare,
    minimumFare: roundMoney(config.minimumFare),
    platformCommission: breakdown.platformCommission,
    totalFare,
    partnerEarnings: breakdown.netPayableAmount,
    currency: config.currency ?? DEFAULT_CURRENCY,
  };
}

export interface PartnerCandidate {
  partnerId: string;
  isOnline: boolean;
  verificationStatus: string;
  capabilities: PartnerCapability[];
  activeCapability: PartnerCapability | null;
  activeDeliveryJobsCount: number;
  activeRidesCount: number;
  maxConcurrentDeliveries: number;
  location: GeoPoint;
  serviceRadiusKm: number;
  ratingAverage: number;
}

export function isPartnerEligibleForDelivery(
  candidate: PartnerCandidate,
  pickupLocation: GeoPoint,
): boolean {
  if (!candidate.isOnline || candidate.verificationStatus !== 'approved') {
    return false;
  }
  if (!candidate.capabilities.includes('delivery')) {
    return false;
  }
  if (candidate.activeRidesCount > 0) {
    return false;
  }
  if (candidate.activeDeliveryJobsCount >= candidate.maxConcurrentDeliveries) {
    return false;
  }
  const distance = haversineDistanceKm(candidate.location, pickupLocation);
  return distance <= candidate.serviceRadiusKm;
}

export function isPartnerEligibleForRide(
  candidate: PartnerCandidate,
  pickupLocation: GeoPoint,
): boolean {
  if (!candidate.isOnline || candidate.verificationStatus !== 'approved') {
    return false;
  }
  if (!candidate.capabilities.includes('ride')) {
    return false;
  }
  if (candidate.activeRidesCount > 0 || candidate.activeDeliveryJobsCount > 0) {
    return false;
  }
  const distance = haversineDistanceKm(candidate.location, pickupLocation);
  return distance <= candidate.serviceRadiusKm;
}

export function rankPartnerCandidates(
  candidates: PartnerCandidate[],
  pickupLocation: GeoPoint,
): Array<PartnerCandidate & { distanceKm: number; score: number }> {
  return candidates
    .map((c) => {
      const distanceKm = haversineDistanceKm(c.location, pickupLocation);
      const score = 100 - distanceKm * 8 + c.ratingAverage * 5 - c.activeDeliveryJobsCount * 10;
      return { ...c, distanceKm, score };
    })
    .toSorted((a, b) => b.score - a.score);
}

export interface BundleStopInput {
  orderId: string;
  storeId: string;
  storeName: string;
  orderType: string;
  location: GeoPoint;
}

/**
 * Order non-hot-food pickups (groceries/retail) before food/home_food so hot food
 * is picked up last on a single bundled delivery route.
 */
export function sequenceBundlePickupStops(stops: readonly BundleStopInput[]): BundleStopInput[] {
  const priority = (orderType: string): number => {
    if (orderType === 'food' || orderType === 'home_food') return 2;
    return 1;
  };
  return [...stops].sort((a, b) => priority(a.orderType) - priority(b.orderType));
}

/**
 * Single bundled delivery fee: base distance fee across the multi-stop route plus
 * a flat per-extra-stop surcharge (instead of charging separate full delivery fees).
 */
export function calculateBundledDeliveryFee(
  orderedPickupLocations: readonly GeoPoint[],
  dropoffLocation: GeoPoint,
): { routeDistanceKm: number; deliveryFee: number } {
  const points = [...orderedPickupLocations, dropoffLocation];
  const routeDistanceKm = calculateTrackedDistanceKm(points);
  const extraStops = Math.max(0, orderedPickupLocations.length - 1);
  const deliveryFee = roundMoney(Math.max(25, routeDistanceKm * 8) + extraStops * 15);
  return { routeDistanceKm, deliveryFee };
}

export interface BundlePricingStoreInput {
  storeId: string;
  storeName: string;
  orderType: string;
  subtotal: number;
  location: GeoPoint;
}

export interface BundlePricingStoreBreakdown {
  storeId: string;
  storeName: string;
  orderType: string;
  subtotal: number;
  deliveryFee: number;
  taxAmount: number;
  discountAmount: number;
  totalAmount: number;
}

export interface BundlePricingResult {
  routeDistanceKm: number;
  extraStopCount: number;
  extraStopSurcharge: number;
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  deliveryFee: number;
  totalAmount: number;
  orderedStops: BundleStopInput[];
  stores: BundlePricingStoreBreakdown[];
}

/**
 * Shared authoritative bundle pricing used by both POST /orders/bundle/quote
 * and POST /orders/bundle so quote and order creation never diverge.
 */
export function calculateBundleOrderPricing(
  storeInputs: readonly BundlePricingStoreInput[],
  dropoffLocation: GeoPoint,
): BundlePricingResult {
  const orderedStops = sequenceBundlePickupStops(
    storeInputs.map((s) => ({
      orderId: s.storeId,
      storeId: s.storeId,
      storeName: s.storeName,
      orderType: s.orderType,
      location: s.location,
    })),
  );
  const { routeDistanceKm, deliveryFee } = calculateBundledDeliveryFee(
    orderedStops.map((s) => s.location),
    dropoffLocation,
  );
  const extraStopCount = Math.max(0, orderedStops.length - 1);
  const extraStopSurcharge = roundMoney(extraStopCount * 15);
  const subtotal = roundMoney(storeInputs.reduce((sum, s) => sum + s.subtotal, 0));
  const discountAmount = 0;
  const taxAmount = roundMoney(subtotal * 0.05);
  const totalAmount = roundMoney(subtotal + deliveryFee + taxAmount);

  const stores = storeInputs.map((s, index) => {
    const storeTax = roundMoney(s.subtotal * 0.05);
    const allocatedDelivery = index === 0 ? deliveryFee : 0;
    return {
      storeId: s.storeId,
      storeName: s.storeName,
      orderType: s.orderType,
      subtotal: s.subtotal,
      deliveryFee: allocatedDelivery,
      taxAmount: storeTax,
      discountAmount: 0,
      totalAmount: roundMoney(s.subtotal + storeTax + allocatedDelivery),
    };
  });

  return {
    routeDistanceKm,
    extraStopCount,
    extraStopSurcharge,
    subtotal,
    discountAmount,
    taxAmount,
    deliveryFee,
    totalAmount,
    orderedStops,
    stores,
  };
}

export function isRideHandoffWindowActive(
  expiresAt: Date | null | undefined,
  now: Date = new Date(),
): boolean {
  if (!expiresAt) return false;
  return now.getTime() <= expiresAt.getTime();
}
