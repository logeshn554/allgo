import { Tabs } from 'expo-router';
import { useMobileTabScreenOptions } from '@org/ui-mobile';

export default function DriverTabLayout() {
  const tabScreenOptions = useMobileTabScreenOptions();

  return (
    <Tabs screenOptions={tabScreenOptions}>
      <Tabs.Screen name="home" options={{ title: 'Home' }} />
      <Tabs.Screen name="deliveries" options={{ title: 'Deliveries' }} />
      <Tabs.Screen name="map" options={{ title: 'Map' }} />
      <Tabs.Screen name="earnings" options={{ title: 'Earnings' }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile' }} />
    </Tabs>
  );
}
