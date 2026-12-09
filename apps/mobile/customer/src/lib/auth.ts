import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { createApiClient } from '@org/api-client';
import { createAppAuthClient, type AuthStorage } from '@org/auth/client';
import { APP_IDS } from '@org/constants';

const API_BASE = process.env['EXPO_PUBLIC_API_URL'] || 'http://localhost:3000';

const nativeSecureStorage: AuthStorage = {
  getItem: (key) =>
    Platform.OS === 'web'
      ? (typeof globalThis.localStorage !== 'undefined' ? globalThis.localStorage.getItem(key) : null)
      : SecureStore.getItemAsync(key),
  setItem: (key, value) =>
    Platform.OS === 'web'
      ? void (typeof globalThis.localStorage !== 'undefined' && globalThis.localStorage.setItem(key, value))
      : SecureStore.setItemAsync(key, value),
  removeItem: (key) =>
    Platform.OS === 'web'
      ? void (typeof globalThis.localStorage !== 'undefined' && globalThis.localStorage.removeItem(key))
      : SecureStore.deleteItemAsync(key),
};

export const mobileCustomerAuthClient = createAppAuthClient({
  baseURL: API_BASE,
  appId: APP_IDS.CUSTOMER,
  appVersion: '1.0.0',
  storage: nativeSecureStorage,
});

export const mobileCustomerApi = createApiClient({
  baseUrl: API_BASE,
  appId: APP_IDS.CUSTOMER,
  getToken: () => mobileCustomerAuthClient.getToken(),
  getDeviceId: () => mobileCustomerAuthClient.getDeviceId(),
});
