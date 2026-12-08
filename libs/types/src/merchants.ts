import type {
  MerchantBusinessType,
  SubscriptionPlanTier,
  SubscriptionTargetType,
} from '@org/constants';

export interface NearbyStoreResult {
  storeId: string;
  storeName: string;
  slug: string;
  merchantAccountId: string;
  businessType: MerchantBusinessType;
  brandId: string | null;
  brandName: string | null;
  latitude: number;
  longitude: number;
  distanceKm: number;
  serviceRadiusKm: number;
  isOpen: boolean;
  isSubscribed: boolean;
  ratingAverage: number;
  ratingCount: number;
}

export interface SubscriptionPlanSummary {
  id: string;
  tier: SubscriptionPlanTier;
  name: string;
  monthlyPrice: string;
  annualPrice: string;
  maxStores: number;
  maxStaff: number;
  maxProducts: number;
  maxMonthlyOrders: number;
}

export interface CustomerSubscriptionSummary {
  id: string;
  targetType: SubscriptionTargetType;
  targetId: string;
  targetName: string;
  notifyNewProducts: boolean;
  notifyOffers: boolean;
  notifyAnnouncements: boolean;
  createdAt: string;
}
