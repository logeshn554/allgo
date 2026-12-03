import type {
  AccountStatus,
  AppId,
  DeliveryJobStatus,
  MerchantBusinessType,
  MerchantRole,
  NotificationChannel,
  OrderStatus,
  OrderType,
  PartnerCapability,
  PaymentStatus,
  PlatformRole,
  RideStatus,
  SubscriptionPlanTier,
  SubscriptionTargetType,
  VerificationStatus,
} from '@org/constants';

export interface ApiSuccessResponse<T> {
  success: true;
  data: T;
  meta?: PaginationMeta;
  requestId?: string;
}

export interface ApiErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
  requestId?: string;
}

export type ApiResponse<T> = ApiSuccessResponse<T> | ApiErrorResponse;

export interface PaginationParams {
  page?: number;
  limit?: number;
  search?: string;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface GeoPoint {
  latitude: number;
  longitude: number;
}

export interface AuthenticatedIdentity {
  userId: string;
  sessionId: string;
  name: string;
  email: string;
  isPlaceholderEmail: boolean;
  phoneNumber: string | null;
  phoneNumberVerified: boolean;
  role: string | null;
  banned: boolean;
  appAccess: UserAppAccessSummary[];
  platformStaff: PlatformStaffSummary | null;
  customerProfile: CustomerProfileSummary | null;
  merchantMemberships: MerchantMembershipSummary[];
  mobilityPartner: MobilityPartnerSummary | null;
}

export interface UserAppAccessSummary {
  appId: AppId;
  status: AccountStatus;
  onboardingCompleted: boolean;
}

export interface PlatformStaffSummary {
  id: string;
  role: PlatformRole;
  department: string | null;
  status: AccountStatus;
}

export interface CustomerProfileSummary {
  id: string;
  displayName: string;
  contactEmail: string | null;
  defaultLatitude: number | null;
  defaultLongitude: number | null;
  status: AccountStatus;
}

export interface MerchantMembershipSummary {
  id: string;
  merchantAccountId: string;
  merchantName: string;
  businessType: MerchantBusinessType;
  role: MerchantRole;
  brandId: string | null;
  storeId: string | null;
  status: AccountStatus;
  verificationStatus: VerificationStatus;
}

export interface MobilityPartnerSummary {
  id: string;
  fullName: string;
  verificationStatus: VerificationStatus;
  capabilities: PartnerCapability[];
  isOnline: boolean;
  activeCapability: PartnerCapability | null;
}

export interface DeviceSessionSummary {
  id: string;
  sessionId: string;
  deviceId: string;
  deviceName: string;
  deviceType: string;
  os: string | null;
  browser: string | null;
  appId: AppId;
  appVersion: string | null;
  ipAddress: string | null;
  isCurrent: boolean;
  isTrusted: boolean;
  lastActiveAt: string;
  expiresAt: string;
}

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

export interface OrderSummary {
  id: string;
  orderNumber: string;
  orderType: OrderType;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  customerId: string;
  merchantAccountId: string;
  storeId: string;
  subtotal: string;
  deliveryFee: string;
  taxAmount: string;
  discountAmount: string;
  totalAmount: string;
  currency: string;
  createdAt: string;
}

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

export interface NotificationDispatchRequest {
  userId?: string;
  channel: NotificationChannel;
  templateKey: string;
  recipient: string;
  title?: string;
  body: string;
  metadata?: Record<string, unknown>;
}
