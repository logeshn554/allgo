import {
  DELIVERY_JOB_STATUSES,
  ORDER_STATUSES,
  RIDE_STATUSES,
  type DeliveryJobStatus,
  type OrderStatus,
  type RideStatus,
} from '@org/constants';
import type { FareEstimateResult } from '@org/types';
import { formatCurrency, roundMoney } from '@org/utils';
import type { CartLineItemData, OrderTimelineStep, PriceSummaryData } from './props';

const ORDER_HAPPY_PATH: OrderStatus[] = [
  ORDER_STATUSES.CONFIRMED,
  ORDER_STATUSES.MERCHANT_ACCEPTED,
  ORDER_STATUSES.PREPARING,
  ORDER_STATUSES.READY_FOR_PICKUP,
  ORDER_STATUSES.PARTNER_ASSIGNED,
  ORDER_STATUSES.PICKED_UP,
  ORDER_STATUSES.IN_TRANSIT,
  ORDER_STATUSES.DELIVERED,
];

const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  created: 'Created',
  payment_pending: 'Payment Pending',
  confirmed: 'Confirmed',
  merchant_accepted: 'Accepted',
  preparing: 'Preparing',
  ready_for_pickup: 'Ready for Pickup',
  partner_assigned: 'Partner Assigned',
  picked_up: 'Picked Up',
  in_transit: 'In Transit',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
  failed_delivery: 'Delivery Failed',
  refunded: 'Refunded',
};

const DELIVERY_STATUS_LABELS: Record<DeliveryJobStatus, string> = {
  pending_assignment: 'Pending Assignment',
  offered: 'Offered',
  accepted: 'Accepted',
  arrived_at_merchant: 'At Merchant',
  picked_up: 'Picked Up',
  arrived_at_customer: 'At Customer',
  delivered: 'Delivered',
  failed: 'Failed',
  cancelled: 'Cancelled',
};

const RIDE_STATUS_LABELS: Record<RideStatus, string> = {
  requested: 'Requested',
  handoff_offered: 'Ride Offer Pending',
  searching_partner: 'Searching Partner',
  partner_assigned: 'Partner Assigned',
  partner_arriving: 'Arriving',
  partner_arrived: 'Arrived',
  in_progress: 'In Progress',
  completed: 'Completed',
  cancelled_by_customer: 'Cancelled by Customer',
  cancelled_by_partner: 'Cancelled by Partner',
  cancelled_by_system: 'Cancelled',
};

export function calculateCartSummary(
  items: CartLineItemData[],
  deliveryFee = 0,
  taxRatePercent = 0,
  discountAmount = 0,
): PriceSummaryData {
  const subtotal = roundMoney(
    items.reduce((sum, item) => sum + item.unitPrice * Math.max(0, item.quantity), 0),
  );
  const safeDelivery = roundMoney(Math.max(0, deliveryFee));
  const taxAmount = roundMoney((subtotal * Math.max(0, taxRatePercent)) / 100);
  const safeDiscount = roundMoney(Math.max(0, discountAmount));
  const totalAmount = roundMoney(Math.max(0, subtotal + safeDelivery + taxAmount - safeDiscount));
  return {
    subtotal,
    deliveryFee: safeDelivery,
    taxAmount,
    discountAmount: safeDiscount,
    totalAmount,
  };
}

export function getOrderStatusLabel(status: OrderStatus): string {
  return ORDER_STATUS_LABELS[status] ?? status;
}

export function getOrderTimelineSteps(currentStatus: OrderStatus): OrderTimelineStep[] {
  const currentIdx = ORDER_HAPPY_PATH.indexOf(currentStatus);
  return ORDER_HAPPY_PATH.map((status, idx) => ({
    status,
    label: getOrderStatusLabel(status),
    completed: currentIdx >= 0 && idx < currentIdx,
    current: idx === currentIdx,
  }));
}

export function getDeliveryStatusLabel(status: DeliveryJobStatus): string {
  return DELIVERY_STATUS_LABELS[status] ?? status;
}

export function getRideStatusLabel(status: RideStatus): string {
  return RIDE_STATUS_LABELS[status] ?? status;
}

export function formatRideEstimateSummary(estimate: FareEstimateResult): {
  title: string;
  fareLabel: string;
  etaLabel: string;
} {
  return {
    title: `${estimate.categoryName} (${estimate.vehicleType})`,
    fareLabel: formatCurrency(estimate.totalFare, estimate.currency),
    etaLabel: `${estimate.estimatedDurationMin} min • ${estimate.distanceKm} km`,
  };
}

export { DELIVERY_JOB_STATUSES, RIDE_STATUSES };
