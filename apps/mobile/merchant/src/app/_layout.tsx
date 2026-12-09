import '../../global.css';
import { Stack } from 'expo-router';
import { MobileProviders, ToastHost, useMobileStackScreenOptions } from '@org/ui-mobile';
import { SessionProvider } from '../store/session';

function MerchantNavigator() {
  const stackScreenOptions = useMobileStackScreenOptions();

  return (
    <Stack screenOptions={stackScreenOptions}>
      <Stack.Screen name="index" />
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="(auth)" />
      <Stack.Screen name="analytics/index" options={{ headerShown: true, title: 'Analytics' }} />
      <Stack.Screen name="inventory/index" options={{ headerShown: true, title: 'Inventory' }} />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <MobileProviders>
      <ToastHost>
        <SessionProvider>
          <MerchantNavigator />
        </SessionProvider>
      </ToastHost>
    </MobileProviders>
  );
}
