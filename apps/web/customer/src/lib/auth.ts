'use client';

import { createApiClient } from '@org/api-client';
import { createAppAuthClient, createMemoryAuthStorage } from '@org/auth/client';
import { APP_IDS } from '@org/constants';

const API_BASE = process.env['NEXT_PUBLIC_API_URL'] ?? '';
if (!API_BASE && process.env['NODE_ENV'] === 'production') {
  throw new Error('NEXT_PUBLIC_API_URL must be configured in production');
}

export const customerAuthClient = createAppAuthClient({
  baseURL: API_BASE,
  appId: APP_IDS.CUSTOMER,
  appVersion: '1.0.0',
  storage: createMemoryAuthStorage(),
});

export const customerApi = createApiClient({
  baseUrl: API_BASE,
  appId: APP_IDS.CUSTOMER,
});
