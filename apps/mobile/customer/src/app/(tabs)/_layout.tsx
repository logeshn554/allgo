import { Tabs } from 'expo-router';
import { useMobileTabScreenOptions } from '@org/ui-mobile';

export default function CustomerTabLayout() {
  const tabScreenOptions = useMobileTabScreenOptions();

  return (
    <Tabs screenOptions={tabScreenOptions}>
      <Tabs.Screen name="home" options={{ title: 'Home' }} />
      <Tabs.Screen name="explore" options={{ title: 'Explore' }} />
      <Tabs.Screen name="cart" options={{ title: 'Cart' }} />
      <Tabs.Screen name="account" options={{ title: 'Account' }} />
    </Tabs>
  );
}
