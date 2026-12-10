import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { createApiClient } from '@org/api-client';
import { createAppAuthClient } from '@org/auth/client';
import { createMobileSecureStorage } from '@org/auth/mobile-storage';
import { APP_IDS } from '@org/constants';

const API_BASE = process.env['EXPO_PUBLIC_API_URL'] ?? '';
if (!API_BASE && process.env['NODE_ENV'] === 'production') {
  throw new Error('EXPO_PUBLIC_API_URL must be configured in production');
}

export const mobileCustomerAuthClient = createAppAuthClient({
  baseURL: API_BASE,
  appId: APP_IDS.CUSTOMER,
  appVersion: '1.0.0',
  storage: createMobileSecureStorage(Platform.OS, SecureStore),
});

export const mobileCustomerApi = createApiClient({
  baseUrl: API_BASE,
  appId: APP_IDS.CUSTOMER,
  getToken: () => mobileCustomerAuthClient.getToken(),
  getDeviceId: () => mobileCustomerAuthClient.getDeviceId(),
});
