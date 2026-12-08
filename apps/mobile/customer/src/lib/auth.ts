import { createApiClient } from '@org/api-client';
import { createAppAuthClient } from '@org/auth/client';
import { APP_IDS } from '@org/constants';

const API_BASE = process.env['EXPO_PUBLIC_API_URL'] || 'http://localhost:3000';

export const mobileCustomerAuthClient = createAppAuthClient({
  baseURL: API_BASE,
  appId: APP_IDS.CUSTOMER,
  appVersion: '1.0.0',
});

export const mobileCustomerApi = createApiClient({
  baseURL: API_BASE,
  appId: APP_IDS.CUSTOMER,
});
