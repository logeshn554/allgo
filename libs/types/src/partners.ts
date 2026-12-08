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

export interface PartnerDocumentSummary {
  id: string;
  partnerId: string;
  documentType: string;
  documentNumber: string | null;
  documentUrl: string;
  status: string;
  createdAt: string;
}

export interface PartnerPayoutSummary {
  id: string;
  partnerId: string;
  amount: string;
  currency: string;
  status: string;
  referenceNumber: string | null;
  processedAt: string | null;
  createdAt: string;
}

export interface PartnerRatingSummary {
  id: string;
  partnerId: string;
  sourceType: string;
  sourceId: string;
  rating: number;
  feedback: string | null;
  createdAt: string;
}
