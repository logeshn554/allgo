import type { ReactNode } from 'react';
import { StatusBar, View } from 'react-native';
import type { MobileColorScheme } from '../theme';
import { MobileProviders } from './providers';

export interface MobileRootLayoutProps {
  children: ReactNode;
  colorScheme?: MobileColorScheme;
}

/**
 * Shared root container and providers shell for Expo mobile apps.
 */
export function MobileRootLayout({ children, colorScheme = 'light' }: MobileRootLayoutProps) {
  return (
    <MobileProviders>
      <View className="flex-1 bg-background">
        <StatusBar barStyle={colorScheme === 'dark' ? 'light-content' : 'dark-content'} />
        {children}
      </View>
    </MobileProviders>
  );
}
