import type { RideStatus } from '@org/constants';

export interface FareEstimateResult {
  categoryId: string;
  categoryName: string;
  vehicleType: string;
  distanceKm: number;
  estimatedDurationMin: number;
  baseFare: number;
  distanceFare: number;
  timeFare: number;
  minimumFare: number;
  platformCommission: number;
  totalFare: number;
  partnerEarnings: number;
  currency: string;
}

export interface RideTripSummary {
  id: string;
  rideRequestId: string;
  customerId: string;
  partnerId: string | null;
  categoryId: string;
  status: RideStatus;
  pickupAddress: string;
  dropoffAddress: string;
  estimatedFare: string;
  finalFare: string | null;
  currency: string;
  createdAt: string;
}

export interface RideQuoteSummary {
  id: string;
  categoryId: string;
  categoryName: string;
  vehicleType: string;
  distanceKm: number;
  estimatedDurationMin: number;
  totalFare: string;
  currency: string;
  expiresAt: string;
}
