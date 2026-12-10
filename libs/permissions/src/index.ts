import {
  MERCHANT_ROLES,
  PLATFORM_ROLES,
  type MerchantRole,
  type PlatformRole,
} from '@org/constants';
import type { AuthenticatedIdentity } from '@org/types';

export type PlatformPermission =
  | 'admin:dashboard:read'
  | 'users:read'
  | 'users:suspend'
  | 'users:sessions:revoke'
  | 'users:invite_admin'
  | 'merchants:read'
  | 'merchants:verify'
  | 'merchants:suspend'
  | 'partners:read'
  | 'partners:verify'
  | 'partners:suspend'
  | 'partners:payouts:manage'
  | 'orders:read'
  | 'orders:manage'
  | 'orders:refund'
  | 'rides:read'
  | 'rides:manage'
  | 'subscriptions:read'
  | 'subscriptions:manage'
  | 'finance:read'
  | 'finance:manage'
  | 'settings:read'
  | 'settings:manage'
  | 'content:moderate';

export type MerchantPermission =
  | 'merchant:read'
  | 'merchant:update'
  | 'brand:manage'
  | 'store:create'
  | 'store:manage'
  | 'staff:manage'
  | 'catalog:manage'
  | 'inventory:manage'
  | 'orders:read'
  | 'orders:fulfill'
  | 'orders:refund'
  | 'subscriptions:manage'
  | 'analytics:read'
  | 'settlements:read';

const PLATFORM_ROLE_PERMISSIONS: Record<PlatformRole, readonly PlatformPermission[]> = {
  [PLATFORM_ROLES.SUPER_ADMIN]: [
    'admin:dashboard:read',
    'users:read',
    'users:suspend',
    'users:sessions:revoke',
    'users:invite_admin',
    'merchants:read',
    'merchants:verify',
    'merchants:suspend',
    'partners:read',
    'partners:verify',
    'partners:suspend',
    'partners:payouts:manage',
    'orders:read',
    'orders:manage',
    'orders:refund',
    'rides:read',
    'rides:manage',
    'subscriptions:read',
    'subscriptions:manage',
    'finance:read',
    'finance:manage',
    'settings:read',
    'settings:manage',
    'content:moderate',
  ],
  [PLATFORM_ROLES.ADMIN]: [
    'admin:dashboard:read',
    'users:read',
    'users:suspend',
    'users:sessions:revoke',
    'users:invite_admin',
    'merchants:read',
    'merchants:verify',
    'merchants:suspend',
    'partners:read',
    'partners:verify',
    'partners:suspend',
    'orders:read',
    'orders:manage',
    'rides:read',
    'rides:manage',
    'subscriptions:read',
    'subscriptions:manage',
    'settings:read',
    'content:moderate',
  ],
  [PLATFORM_ROLES.OPERATIONS_MANAGER]: [
    'admin:dashboard:read',
    'merchants:read',
    'partners:read',
    'orders:read',
    'orders:manage',
    'rides:read',
    'rides:manage',
  ],
  [PLATFORM_ROLES.SUPPORT_MANAGER]: [
    'admin:dashboard:read',
    'users:read',
    'users:sessions:revoke',
    'orders:read',
    'orders:manage',
    'rides:read',
  ],
  [PLATFORM_ROLES.FINANCE_MANAGER]: [
    'admin:dashboard:read',
    'finance:read',
    'finance:manage',
    'partners:payouts:manage',
    'orders:read',
    'orders:refund',
    'subscriptions:read',
    'subscriptions:manage',
  ],
  [PLATFORM_ROLES.VERIFICATION_MANAGER]: [
    'admin:dashboard:read',
    'merchants:read',
    'merchants:verify',
    'partners:read',
    'partners:verify',
  ],
  [PLATFORM_ROLES.CONTENT_MODERATOR]: [
    'admin:dashboard:read',
    'merchants:read',
    'content:moderate',
  ],
};

const MERCHANT_ROLE_PERMISSIONS: Record<MerchantRole, readonly MerchantPermission[]> = {
  [MERCHANT_ROLES.BUSINESS_OWNER]: [
    'merchant:read',
    'merchant:update',
    'brand:manage',
    'store:create',
    'store:manage',
    'staff:manage',
    'catalog:manage',
    'inventory:manage',
    'orders:read',
    'orders:fulfill',
    'orders:refund',
    'subscriptions:manage',
    'analytics:read',
    'settlements:read',
  ],
  [MERCHANT_ROLES.BRAND_MANAGER]: [
    'merchant:read',
    'brand:manage',
    'store:create',
    'store:manage',
    'staff:manage',
    'catalog:manage',
    'inventory:manage',
    'orders:read',
    'orders:fulfill',
    'analytics:read',
  ],
  [MERCHANT_ROLES.STORE_MANAGER]: [
    'merchant:read',
    'store:manage',
    'staff:manage',
    'catalog:manage',
    'inventory:manage',
    'orders:read',
    'orders:fulfill',
    'analytics:read',
  ],
  [MERCHANT_ROLES.INVENTORY_MANAGER]: [
    'merchant:read',
    'catalog:manage',
    'inventory:manage',
    'orders:read',
  ],
  [MERCHANT_ROLES.STAFF]: ['merchant:read', 'orders:read', 'orders:fulfill'],
};

export class AuthorizationError extends Error {
  readonly code = 'FORBIDDEN';
  readonly statusCode = 403;

  constructor(message = 'Forbidden') {
    super(message);
    this.name = 'AuthorizationError';
  }
}

export function getPlatformRolePermissions(
  role: PlatformRole | null | undefined,
): readonly PlatformPermission[] {
  if (!role) return [];
  return PLATFORM_ROLE_PERMISSIONS[role] ?? [];
}

export function hasPlatformPermission(
  role: PlatformRole | null | undefined,
  permission: PlatformPermission,
): boolean {
  if (!role) return false;
  const perms = PLATFORM_ROLE_PERMISSIONS[role];
  return Boolean(perms?.includes(permission));
}

export function assertPlatformPermission(
  identity: AuthenticatedIdentity,
  permission: PlatformPermission,
): void {
  if (identity.banned) {
    throw new AuthorizationError('Account is suspended');
  }
  const staff = identity.platformStaff;
  if (!staff || staff.status !== 'active') {
    throw new AuthorizationError('Platform staff access required');
  }
  if (!hasPlatformPermission(staff.role, permission)) {
    throw new AuthorizationError(`Missing platform permission: ${permission}`);
  }
}

export function hasMerchantPermission(role: MerchantRole, permission: MerchantPermission): boolean {
  return MERCHANT_ROLE_PERMISSIONS[role].includes(permission);
}

export function assertMerchantAccess(
  identity: AuthenticatedIdentity,
  merchantAccountId: string,
  permission: MerchantPermission,
  options?: { storeId?: string | null; brandId?: string | null },
): void {
  if (identity.banned) {
    throw new AuthorizationError('Account is suspended');
  }
  const memberships = identity.merchantMemberships.filter(
    (m) => m.merchantAccountId === merchantAccountId && m.status === 'active',
  );
  if (memberships.length === 0) {
    throw new AuthorizationError('You do not belong to this merchant account');
  }

  const matching = memberships.find((m) => {
    if (!hasMerchantPermission(m.role, permission)) {
      return false;
    }
    if (m.role === MERCHANT_ROLES.BUSINESS_OWNER) {
      return true;
    }
    if (options?.storeId && m.storeId && m.storeId !== options.storeId) {
      return false;
    }
    if (options?.brandId && m.brandId && m.brandId !== options.brandId) {
      return false;
    }
    return true;
  });

  if (!matching) {
    throw new AuthorizationError(`Missing merchant permission (${permission}) for this resource`);
  }

  if (permission !== 'merchant:read' && matching.verificationStatus !== 'approved') {
    throw new AuthorizationError(
      'Merchant account must be approved before performing operational actions',
    );
  }
}

export function assertCustomerOwnership(
  identity: AuthenticatedIdentity,
  ownerCustomerId: string,
): void {
  if (identity.banned) {
    throw new AuthorizationError('Account is suspended');
  }
  if (!identity.customerProfile || identity.customerProfile.id !== ownerCustomerId) {
    throw new AuthorizationError('Cannot access another customer resource');
  }
}

export function assertPartnerOwnership(
  identity: AuthenticatedIdentity,
  ownerPartnerId: string,
): void {
  if (identity.banned) {
    throw new AuthorizationError('Account is suspended');
  }
  if (!identity.mobilityPartner || identity.mobilityPartner.id !== ownerPartnerId) {
    throw new AuthorizationError('Cannot access another mobility partner resource');
  }
}
