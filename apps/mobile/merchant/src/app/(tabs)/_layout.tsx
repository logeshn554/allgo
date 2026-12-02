import { Tabs } from 'expo-router';
import { useMobileTabScreenOptions } from '@org/ui-mobile';

export default function MerchantTabLayout() {
  const tabScreenOptions = useMobileTabScreenOptions();

  return (
    <Tabs screenOptions={tabScreenOptions}>
      <Tabs.Screen name="dashboard" options={{ title: 'Dashboard' }} />
      <Tabs.Screen name="orders" options={{ title: 'Orders' }} />
      <Tabs.Screen name="products" options={{ title: 'Products' }} />
      <Tabs.Screen name="store" options={{ title: 'Store' }} />
      <Tabs.Screen name="account" options={{ title: 'Account' }} />
    </Tabs>
  );
}
