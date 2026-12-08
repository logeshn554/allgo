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

export interface MerchantDocumentSummary {
  id: string;
  merchantAccountId: string;
  documentType: string;
  documentNumber: string | null;
  documentUrl: string;
  status: string;
  createdAt: string;
}

export interface BusinessHourSummary {
  id: string;
  storeId: string;
  dayOfWeek: number;
  openTime: string;
  closeTime: string;
  isClosed: boolean;
}

export interface ServiceAreaSummary {
  id: string;
  storeId: string | null;
  name: string;
  city: string;
  centerLatitude: number;
  centerLongitude: number;
  radiusKm: number;
  isActive: boolean;
  createdAt: string;
}

export interface MerchantContentSummary {
  id: string;
  merchantAccountId: string;
  title: string;
  body: string;
  mediaUrls: string[];
  isPublished: boolean;
  createdAt: string;
}
