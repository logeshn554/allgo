import '../../global.css';
import { Stack } from 'expo-router';
import { MobileProviders, ToastHost, useMobileStackScreenOptions } from '@org/ui-mobile';

function CustomerNavigator() {
  const stackScreenOptions = useMobileStackScreenOptions();

  return (
    <Stack screenOptions={stackScreenOptions}>
      <Stack.Screen name="index" />
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="(auth)" />
      <Stack.Screen
        name="products/[productId]"
        options={{ headerShown: true, title: 'Product Details' }}
      />
      <Stack.Screen name="checkout/index" options={{ headerShown: true, title: 'Checkout' }} />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <MobileProviders>
      <ToastHost>
        <CustomerNavigator />
      </ToastHost>
    </MobileProviders>
  );
}
