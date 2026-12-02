import { Uniwind } from 'uniwind';
import type { MobileColorScheme } from '../theme';

const MOBILE_THEME_STORAGE_KEY = 'allgo-mobile-theme';

interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

type GlobalWithTheme = typeof globalThis & {
  allgoMobileTheme?: MobileColorScheme;
  localStorage?: StorageLike;
};

function isColorScheme(value: string | null): value is MobileColorScheme {
  return value === 'light' || value === 'dark';
}

function getWebStorage(): StorageLike | null {
  const globalStore = globalThis as GlobalWithTheme;
  return globalStore.localStorage ?? null;
}

/**
 * Read the persisted theme preference without falling back to system appearance.
 */
export function getPersistedMobileTheme(): MobileColorScheme | null {
  const globalStore = globalThis as GlobalWithTheme;
  const storage = getWebStorage();

  if (storage) {
    try {
      const stored = storage.getItem(MOBILE_THEME_STORAGE_KEY);
      if (isColorScheme(stored)) {
        globalStore.allgoMobileTheme = stored;
        return stored;
      }
    } catch {
      // Ignore storage access errors in restricted web contexts.
    }
  }

  return globalStore.allgoMobileTheme ?? null;
}

/**
 * Persist and apply an explicit light/dark theme (disables adaptive system switching).
 */
export function setMobileTheme(theme: MobileColorScheme): void {
  const globalStore = globalThis as GlobalWithTheme;
  globalStore.allgoMobileTheme = theme;
  const storage = getWebStorage();

  if (storage) {
    try {
      storage.setItem(MOBILE_THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage access errors in restricted web contexts.
    }
  }

  Uniwind.setTheme(theme);
}

/**
 * Restore the saved theme or apply the explicit default theme instead of system mode.
 */
export function restoreMobileTheme(defaultTheme: MobileColorScheme = 'light'): MobileColorScheme {
  const resolved = getPersistedMobileTheme() ?? defaultTheme;
  Uniwind.setTheme(resolved);
  return resolved;
}
