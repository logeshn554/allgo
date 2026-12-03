'use client';

import { createApiClient } from '@org/api-client';
import { createAppAuthClient } from '@org/auth/client';
import { APP_IDS } from '@org/constants';

const API_BASE = process.env['NEXT_PUBLIC_API_URL'] || 'http://localhost:3000';

export const driverAuthClient = createAppAuthClient({
  baseURL: API_BASE,
  appId: APP_IDS.DRIVER,
  appVersion: '1.0.0',
});

export const driverApi = createApiClient({
  baseUrl: API_BASE,
  appId: APP_IDS.DRIVER,
});
