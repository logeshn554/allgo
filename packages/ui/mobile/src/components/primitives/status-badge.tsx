import {
  getDeliveryStatusLabel,
  getOrderStatusLabel,
  getRideStatusLabel,
} from '@org/app-core';
import type {
  DeliveryJobStatus,
  OrderStatus,
  RideStatus,
  VerificationStatus,
} from '@org/constants';
import { AppBadge, type BadgeTone } from './app-badge';

export interface StatusBadgeProps {
  kind: 'order' | 'delivery' | 'ride' | 'verification';
  status: string;
}

function resolveTone(status: string): BadgeTone {
  if (
    status === 'delivered' ||
    status === 'completed' ||
    status === 'approved' ||
    status === 'confirmed'
  ) {
    return 'success';
  }
  if (
    status === 'cancelled' ||
    status === 'failed' ||
    status === 'failed_delivery' ||
    status === 'rejected' ||
    status === 'suspended' ||
    status.startsWith('cancelled_')
  ) {
    return 'danger';
  }
  if (
    status === 'pending' ||
    status === 'payment_pending' ||
    status === 'pending_assignment' ||
    status === 'under_review' ||
    status === 'refunded'
  ) {
    return 'warning';
  }
  return 'info';
}

function resolveLabel(kind: StatusBadgeProps['kind'], status: string): string {
  if (kind === 'order') return getOrderStatusLabel(status as OrderStatus);
  if (kind === 'delivery') return getDeliveryStatusLabel(status as DeliveryJobStatus);
  if (kind === 'ride') return getRideStatusLabel(status as RideStatus);
  const verification = status as VerificationStatus;
  return verification.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

export function StatusBadge({ kind, status }: StatusBadgeProps) {
  return <AppBadge label={resolveLabel(kind, status)} tone={resolveTone(status)} />;
}
