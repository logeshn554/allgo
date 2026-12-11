export interface DashboardMetrics {
  totalUsers: number;
  totalCustomers: number;
  totalMerchants: number;
  totalBrands: number;
  totalStores: number;
  totalMobilityPartners: number;
  totalOrders: number;
  totalRides: number;
}

export interface AdminUserRow {
  id: string;
  name: string;
  email: string;
  emailVerified?: boolean;
  phoneNumber: string | null;
  phoneNumberVerified?: boolean | null;
  role: string | null;
  banned: boolean | null;
  banReason?: string | null;
  banExpires?: string | Date | null;
  createdAt?: string | Date;
  updatedAt?: string | Date;
}

export interface AdminUserSessionRow {
  id: string;
  expiresAt: string | Date;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string | Date;
}

export interface AdminAuditLogRow {
  id: string;
  actorUserId: string | null;
  action: string;
  resourceType: string;
  resourceId: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string | Date;
}

export interface AdminUserDetail {
  user: AdminUserRow & {
    image?: string | null;
    banExpires?: string | Date | null;
  };
  platformStaff: {
    id: string;
    role: string;
    department: string | null;
    status: string;
    createdAt: string | Date;
  } | null;
  customerProfile: {
    id: string;
    displayName: string;
    contactEmail: string | null;
  } | null;
  merchantMemberships: Array<{
    id: string;
    role: string;
    merchantAccountId: string;
    businessName: string;
    businessType: string;
    verificationStatus: string;
  }>;
  mobilityPartner: {
    id: string;
    fullName: string;
    city: string;
    verificationStatus: string;
    status: string;
  } | null;
  sessions: AdminUserSessionRow[];
  auditLogs: AdminAuditLogRow[];
}

export interface AdminMerchantRow {
  id: string;
  businessName: string;
  businessType: string;
  verificationStatus: string;
  status: string;
  createdAt?: string | Date;
}

export interface AdminPartnerRow {
  id: string;
  fullName: string;
  city: string;
  verificationStatus: string;
  status: string;
  createdAt?: string | Date;
}

export interface AdminOrderRow {
  id: string;
  orderNumber: string;
  storeNameSnapshot: string;
  orderType: string;
  status: string;
  paymentStatus: string;
  paymentMethod: string;
  totalAmount: string;
  currency: string;
  createdAt?: string | Date;
}

export interface AdminRideRow {
  id: string;
  pickupAddress: string;
  dropoffAddress: string;
  estimatedDistanceKm: number;
  estimatedDurationMin: number;
  estimatedFare: string;
  paymentMethod: string;
  status: string;
  createdAt?: string | Date;
}

export interface MerchantPlanRow {
  id: string;
  tier: string;
  name: string;
  description: string | null;
  monthlyPrice: string;
  annualPrice: string;
  currency: string;
  maxStores: number;
  maxStaff: number;
  maxProducts: number;
  maxMonthlyOrders: number;
  isActive: boolean;
}

export interface PlatformSettingRow {
  id: string;
  key: string;
  category: string;
  value: Record<string, unknown>;
  updatedAt?: string | Date;
}

export interface RideCategoryRow {
  id: string;
  code: string;
  name: string;
  vehicleType: string;
  baseFare: string;
  perKmRate: string;
  minimumFare: string;
  platformCommissionPercent: string;
  currency: string;
  isActive: boolean;
}

export interface AdminSettingsPayload {
  settings: PlatformSettingRow[];
  rideCategories: RideCategoryRow[];
}

export interface AdminPayoutRow {
  id: string;
  partnerId: string;
  amount: string;
  currency: string;
  status: string;
  referenceNumber: string | null;
  processedBy: string | null;
  processedAt: string | Date | null;
  createdAt: string | Date;
}

export interface AdminSafetyEventRow {
  id: string;
  rideTripId: string;
  reportedByUserId: string;
  eventType: string;
  latitude: number | null;
  longitude: number | null;
  notes: string | null;
  status: string;
  createdAt: string | Date;
}
