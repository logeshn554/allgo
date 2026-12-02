import { useColorScheme } from 'react-native';
import type { MobileColorScheme } from '../theme';

/**
 * Resolve the active React Native color scheme with a light fallback.
 */
export function useThemeScheme(): MobileColorScheme {
  return useColorScheme() === 'dark' ? 'dark' : 'light';
}
