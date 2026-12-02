import type { CurrencyCode, LocaleCode } from '@org/types';

export const DEFAULT_LOCALE: LocaleCode = 'en';
export const SUPPORTED_LOCALES = [
  'en',
  'es',
  'fr',
  'ar',
  'hi',
] as const satisfies readonly LocaleCode[];

export const DEFAULT_CURRENCY: CurrencyCode = 'USD';
export const SUPPORTED_CURRENCIES = [
  'USD',
  'EUR',
  'GBP',
  'INR',
  'AED',
] as const satisfies readonly CurrencyCode[];

export const QUEUE_NAMES = {
  ORDERS: 'orders',
  NOTIFICATIONS: 'notifications',
  PAYMENTS: 'payments',
  INVENTORY: 'inventory',
} as const;

export const WS_EVENTS = {
  ORDER_STATUS_UPDATED: 'order:status-updated',
  DRIVER_LOCATION_UPDATED: 'driver:location-updated',
} as const;
