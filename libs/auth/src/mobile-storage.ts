import type { AuthStorage } from './client.js';

export interface NativeSecureStoreModule {
  getItemAsync(key: string): Promise<string | null>;
  setItemAsync(key: string, value: string): Promise<void>;
  deleteItemAsync(key: string): Promise<void>;
}

/**
 * Shared SecureStore-backed AuthStorage adapter for AllGo mobile apps.
 * Uses expo-secure-store on iOS/Android with safe Keystore error handling,
 * and falls back to localStorage on web.
 */
export function createMobileSecureStorage(
  os: string = 'native',
  secureStore?: NativeSecureStoreModule,
): AuthStorage {
  const memoryFallback = new Map<string, string>();

  return {
    async getItem(key: string): Promise<string | null> {
      if (os === 'web') {
        try {
          return typeof globalThis.localStorage !== 'undefined'
            ? globalThis.localStorage.getItem(key)
            : (memoryFallback.get(key) ?? null);
        } catch {
          return memoryFallback.get(key) ?? null;
        }
      }
      if (!secureStore) {
        return memoryFallback.get(key) ?? null;
      }
      try {
        return await secureStore.getItemAsync(key);
      } catch {
        return memoryFallback.get(key) ?? null;
      }
    },

    async setItem(key: string, value: string): Promise<void> {
      memoryFallback.set(key, value);
      if (os === 'web') {
        try {
          if (typeof globalThis.localStorage !== 'undefined') {
            globalThis.localStorage.setItem(key, value);
          }
        } catch {
          // ignore web storage quota / private mode errors
        }
        return;
      }
      if (!secureStore) {
        return;
      }
      try {
        await secureStore.setItemAsync(key, value);
      } catch {
        // ignore Android Keystore transient errors; memoryFallback retains value
      }
    },

    async removeItem(key: string): Promise<void> {
      memoryFallback.delete(key);
      if (os === 'web') {
        try {
          if (typeof globalThis.localStorage !== 'undefined') {
            globalThis.localStorage.removeItem(key);
          }
        } catch {
          // ignore
        }
        return;
      }
      if (!secureStore) {
        return;
      }
      try {
        await secureStore.deleteItemAsync(key);
      } catch {
        // ignore Keystore deletion errors
      }
    },
  };
}
