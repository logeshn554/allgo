import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { createApiClient } from '@org/api-client';
import { createAppAuthClient } from '@org/auth/client';
import { createMobileSecureStorage } from '@org/auth/mobile-storage';
import { APP_IDS } from '@org/constants';

const API_BASE = process.env['EXPO_PUBLIC_API_URL'] || 'http://localhost:3000';

export const mobileMerchantAuthClient = createAppAuthClient({
  baseURL: API_BASE,
  appId: APP_IDS.MERCHANT,
  appVersion: '1.0.0',
  storage: createMobileSecureStorage(Platform.OS, SecureStore),
});

export const mobileMerchantApi = createApiClient({
  baseUrl: API_BASE,
  appId: APP_IDS.MERCHANT,
  getToken: () => mobileMerchantAuthClient.getToken(),
  getDeviceId: () => mobileMerchantAuthClient.getDeviceId(),
});
