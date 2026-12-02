import { useThemeColor } from 'heroui-native/hooks';
import { mobileTheme } from '../theme';

export const mobileStackScreenOptions = {
  headerShown: false,
  animation: 'slide_from_right',
} as const;

export const mobileTabScreenOptions = {
  headerShown: false,
  tabBarHideOnKeyboard: true,
  tabBarActiveTintColor: mobileTheme.light.accent,
  tabBarInactiveTintColor: mobileTheme.light.muted,
} as const;

/**
 * Theme-reactive Expo Router Stack options resolved from HeroUI Native CSS variables.
 */
export function useMobileStackScreenOptions() {
  const [background, foreground] = useThemeColor(['background', 'foreground']);

  return {
    headerShown: false,
    animation: 'slide_from_right' as const,
    headerStyle: {
      backgroundColor: background,
    },
    headerTintColor: foreground,
    contentStyle: {
      backgroundColor: background,
    },
  };
}

/**
 * Theme-reactive Expo Router Tabs options resolved from HeroUI Native CSS variables.
 */
export function useMobileTabScreenOptions() {
  const [accent, muted, surface, border] = useThemeColor(['accent', 'muted', 'surface', 'border']);

  return {
    headerShown: false,
    tabBarHideOnKeyboard: true,
    tabBarActiveTintColor: accent,
    tabBarInactiveTintColor: muted,
    tabBarStyle: {
      backgroundColor: surface,
      borderTopColor: border,
    },
  };
}
