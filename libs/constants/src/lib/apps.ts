import type { AppId } from '@org/types';

export const APP_IDS = {
  CUSTOMER: 'customer',
  MERCHANT: 'merchant',
  DRIVER: 'driver',
  ADMIN: 'admin',
  DEFAULT: 'default',
} as const satisfies Record<string, AppId>;

export function normalizeAppId(raw?: string | null): AppId {
  const cleaned = (raw ?? '').trim().toLowerCase();
  if (!cleaned) return APP_IDS.DEFAULT;
  if (
    cleaned === 'customer' ||
    cleaned === 'web-customer' ||
    cleaned === 'mobile-customer' ||
    cleaned === 'customer-web' ||
    cleaned === 'customer_mobile'
  ) {
    return APP_IDS.CUSTOMER;
  }
  if (
    cleaned === 'merchant' ||
    cleaned === 'web-merchant' ||
    cleaned === 'mobile-merchant' ||
    cleaned === 'merchant-web' ||
    cleaned === 'merchant_mobile'
  ) {
    return APP_IDS.MERCHANT;
  }
  if (
    cleaned === 'driver' ||
    cleaned === 'partner' ||
    cleaned === 'web-driver' ||
    cleaned === 'mobile-driver' ||
    cleaned === 'partner-web' ||
    cleaned === 'partner_mobile'
  ) {
    return APP_IDS.DRIVER;
  }
  if (cleaned === 'admin' || cleaned === 'web-admin' || cleaned === 'admin-web') {
    return APP_IDS.ADMIN;
  }
  return APP_IDS.DEFAULT;
}
