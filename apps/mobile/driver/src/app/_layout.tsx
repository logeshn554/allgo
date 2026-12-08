import '../../global.css';
import { Stack } from 'expo-router';
import { MobileProviders, ToastHost, useMobileStackScreenOptions } from '@org/ui-mobile';

function DriverNavigator() {
  const stackScreenOptions = useMobileStackScreenOptions();

  return (
    <Stack screenOptions={stackScreenOptions}>
      <Stack.Screen name="index" />
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="(auth)" />
      <Stack.Screen
        name="delivery/[deliveryId]"
        options={{ headerShown: true, title: 'Delivery Details' }}
      />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <MobileProviders>
      <ToastHost>
        <DriverNavigator />
      </ToastHost>
    </MobileProviders>
  );
}
