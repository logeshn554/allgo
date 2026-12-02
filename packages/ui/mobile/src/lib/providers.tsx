import { useLayoutEffect, type ReactNode } from 'react';
import { HeroUINativeProvider } from 'heroui-native/provider';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import type { MobileColorScheme } from '../theme';
import { restoreMobileTheme } from './theme-persistence';

restoreMobileTheme('light');

export interface MobileProvidersProps {
  children: ReactNode;
  defaultTheme?: MobileColorScheme;
}

/**
 * Shared root GestureHandler and HeroUI Native providers for Expo mobile apps.
 */
export function MobileProviders({ children, defaultTheme = 'light' }: MobileProvidersProps) {
  useLayoutEffect(() => {
    restoreMobileTheme(defaultTheme);
  }, [defaultTheme]);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <HeroUINativeProvider>{children}</HeroUINativeProvider>
    </GestureHandlerRootView>
  );
}
