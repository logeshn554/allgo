import type { DeliveryJobStatus } from '@org/constants';

export interface DeliveryJobSummary {
  id: string;
  orderId: string;
  partnerId: string | null;
  status: DeliveryJobStatus;
  pickupLatitude: number;
  pickupLongitude: number;
  dropoffLatitude: number;
  dropoffLongitude: number;
  estimatedDistanceKm: number;
  payoutAmount: string;
}
