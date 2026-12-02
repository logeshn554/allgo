import type { UserRole } from '@org/types';

export const ROLES = {
  CUSTOMER: 'CUSTOMER',
  MERCHANT: 'MERCHANT',
  DRIVER: 'DRIVER',
  ADMIN: 'ADMIN',
} as const satisfies Record<UserRole, UserRole>;

export const ROLE_LIST = [ROLES.CUSTOMER, ROLES.MERCHANT, ROLES.DRIVER, ROLES.ADMIN] as const;

export const ROLE_LABELS: Record<UserRole, string> = {
  CUSTOMER: 'Customer',
  MERCHANT: 'Merchant',
  DRIVER: 'Driver',
  ADMIN: 'Administrator',
};

export function isAdminRole(role: UserRole): boolean {
  return role === ROLES.ADMIN;
}
