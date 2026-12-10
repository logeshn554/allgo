export const APP_IDS = {
  ADMIN: 'admin',
  CUSTOMER: 'customer',
  MERCHANT: 'merchant',
  DRIVER: 'driver',
} as const;

export type AppId = (typeof APP_IDS)[keyof typeof APP_IDS];

export const PLATFORM_ROLES = {
  SUPER_ADMIN: 'super_admin',
  ADMIN: 'admin',
  OPERATIONS_MANAGER: 'operations_manager',
  SUPPORT_MANAGER: 'support_manager',
  FINANCE_MANAGER: 'finance_manager',
  VERIFICATION_MANAGER: 'verification_manager',
  CONTENT_MODERATOR: 'content_moderator',
} as const;

export type PlatformRole = (typeof PLATFORM_ROLES)[keyof typeof PLATFORM_ROLES];

export const ALL_PLATFORM_ROLES: readonly PlatformRole[] = Object.values(PLATFORM_ROLES);

export const MERCHANT_ROLES = {
  BUSINESS_OWNER: 'business_owner',
  BRAND_MANAGER: 'brand_manager',
  STORE_MANAGER: 'store_manager',
  INVENTORY_MANAGER: 'inventory_manager',
  STAFF: 'staff',
} as const;

export type MerchantRole = (typeof MERCHANT_ROLES)[keyof typeof MERCHANT_ROLES];

export const MERCHANT_BUSINESS_TYPES = {
  BRAND: 'brand',
  MULTI_BRANCH: 'multi_branch',
  INDEPENDENT_STORE: 'independent_store',
  RESTAURANT: 'restaurant',
  HOME_KITCHEN: 'home_kitchen',
  INDIVIDUAL_SELLER: 'individual_seller',
} as const;

export type MerchantBusinessType =
  (typeof MERCHANT_BUSINESS_TYPES)[keyof typeof MERCHANT_BUSINESS_TYPES];

export const VERIFICATION_STATUSES = {
  PENDING: 'pending',
  UNDER_REVIEW: 'under_review',
  APPROVED: 'approved',
  REJECTED: 'rejected',
  SUSPENDED: 'suspended',
} as const;

export type VerificationStatus = (typeof VERIFICATION_STATUSES)[keyof typeof VERIFICATION_STATUSES];

export const ACCOUNT_STATUSES = {
  ACTIVE: 'active',
  PENDING_ONBOARDING: 'pending_onboarding',
  SUSPENDED: 'suspended',
  DEACTIVATED: 'deactivated',
} as const;

export type AccountStatus = (typeof ACCOUNT_STATUSES)[keyof typeof ACCOUNT_STATUSES];

export const ORDER_TYPES = {
  FOOD: 'food',
  GROCERY: 'grocery',
  PRODUCT: 'product',
  HOME_FOOD: 'home_food',
  PARCEL: 'parcel',
} as const;

export const PARCEL_SIZES = {
  DOCUMENT: 'document',
  SMALL: 'small',
  MEDIUM: 'medium',
  LARGE: 'large',
} as const;

export type ParcelSize = (typeof PARCEL_SIZES)[keyof typeof PARCEL_SIZES];

export type OrderType = (typeof ORDER_TYPES)[keyof typeof ORDER_TYPES];

export const ORDER_STATUSES = {
  CREATED: 'created',
  PAYMENT_PENDING: 'payment_pending',
  CONFIRMED: 'confirmed',
  MERCHANT_ACCEPTED: 'merchant_accepted',
  PREPARING: 'preparing',
  READY_FOR_PICKUP: 'ready_for_pickup',
  PARTNER_ASSIGNED: 'partner_assigned',
  PICKED_UP: 'picked_up',
  IN_TRANSIT: 'in_transit',
  DELIVERED: 'delivered',
  CANCELLED: 'cancelled',
  FAILED_DELIVERY: 'failed_delivery',
  REFUNDED: 'refunded',
} as const;

export type OrderStatus = (typeof ORDER_STATUSES)[keyof typeof ORDER_STATUSES];

export const DELIVERY_JOB_STATUSES = {
  PENDING_ASSIGNMENT: 'pending_assignment',
  OFFERED: 'offered',
  ACCEPTED: 'accepted',
  ARRIVED_AT_MERCHANT: 'arrived_at_merchant',
  PICKED_UP: 'picked_up',
  ARRIVED_AT_CUSTOMER: 'arrived_at_customer',
  DELIVERED: 'delivered',
  FAILED: 'failed',
  CANCELLED: 'cancelled',
} as const;

export type DeliveryJobStatus = (typeof DELIVERY_JOB_STATUSES)[keyof typeof DELIVERY_JOB_STATUSES];

export const PARTNER_CAPABILITIES = {
  DELIVERY: 'delivery',
  RIDE: 'ride',
} as const;

export type PartnerCapability = (typeof PARTNER_CAPABILITIES)[keyof typeof PARTNER_CAPABILITIES];

export const RIDE_STATUSES = {
  REQUESTED: 'requested',
  HANDOFF_OFFERED: 'handoff_offered',
  SEARCHING_PARTNER: 'searching_partner',
  PARTNER_ASSIGNED: 'partner_assigned',
  PARTNER_ARRIVING: 'partner_arriving',
  PARTNER_ARRIVED: 'partner_arrived',
  IN_PROGRESS: 'in_progress',
  COMPLETED: 'completed',
  CANCELLED_BY_CUSTOMER: 'cancelled_by_customer',
  CANCELLED_BY_PARTNER: 'cancelled_by_partner',
  CANCELLED_BY_SYSTEM: 'cancelled_by_system',
} as const;

export type RideStatus = (typeof RIDE_STATUSES)[keyof typeof RIDE_STATUSES];

export const SUBSCRIPTION_PLAN_TIERS = {
  FREE: 'free',
  STARTER: 'starter',
  PROFESSIONAL: 'professional',
  ENTERPRISE: 'enterprise',
} as const;

export type SubscriptionPlanTier =
  (typeof SUBSCRIPTION_PLAN_TIERS)[keyof typeof SUBSCRIPTION_PLAN_TIERS];

export const SUBSCRIPTION_TARGET_TYPES = {
  BRAND: 'brand',
  STORE: 'store',
  HOME_KITCHEN: 'home_kitchen',
  SELLER: 'seller',
} as const;

export type SubscriptionTargetType =
  (typeof SUBSCRIPTION_TARGET_TYPES)[keyof typeof SUBSCRIPTION_TARGET_TYPES];

export const PAYMENT_STATUSES = {
  PENDING: 'pending',
  AUTHORIZED: 'authorized',
  CAPTURED: 'captured',
  FAILED: 'failed',
  REFUNDED: 'refunded',
  PARTIALLY_REFUNDED: 'partially_refunded',
} as const;

export type PaymentStatus = (typeof PAYMENT_STATUSES)[keyof typeof PAYMENT_STATUSES];

export const NOTIFICATION_CHANNELS = {
  IN_APP: 'in_app',
  PUSH: 'push',
  SMS: 'sms',
  EMAIL: 'email',
} as const;

export type NotificationChannel =
  (typeof NOTIFICATION_CHANNELS)[keyof typeof NOTIFICATION_CHANNELS];

export const DEFAULT_CURRENCY = 'INR';
export const OTP_LENGTH = 6;
export const OTP_EXPIRY_SECONDS = 300;
export const OTP_MAX_ATTEMPTS = 5;

export const DELIVERY_STOP_TYPES = {
  PICKUP: 'pickup',
  DROPOFF: 'dropoff',
} as const;

export type DeliveryStopType = (typeof DELIVERY_STOP_TYPES)[keyof typeof DELIVERY_STOP_TYPES];

export const DELIVERY_STOP_STATUSES = {
  PENDING: 'pending',
  ARRIVED: 'arrived',
  COMPLETED: 'completed',
} as const;

export type DeliveryStopStatus =
  (typeof DELIVERY_STOP_STATUSES)[keyof typeof DELIVERY_STOP_STATUSES];

export const RIDE_HANDOFF_WINDOW_SECONDS = 180;
export const MAX_BUNDLE_STORES = 3;
export const MAX_BUNDLE_DISTANCE_KM = 8;
