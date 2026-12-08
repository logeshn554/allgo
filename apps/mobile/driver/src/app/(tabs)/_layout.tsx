import { Tabs } from 'expo-router';
import { TabBarIcon, useMobileTabScreenOptions } from '@org/ui-mobile';

export default function DriverTabLayout() {
  const tabScreenOptions = useMobileTabScreenOptions();

  return (
    <Tabs screenOptions={tabScreenOptions}>
      <Tabs.Screen
        name="home/index"
        options={{
          title: 'Home',
          tabBarIcon: ({ focused }) => <TabBarIcon label="home" focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="deliveries/index"
        options={{
          title: 'Deliveries',
          tabBarIcon: ({ focused }) => <TabBarIcon label="deliveries" focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="map/index"
        options={{
          title: 'Map',
          tabBarIcon: ({ focused }) => <TabBarIcon label="map" focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="earnings/index"
        options={{
          title: 'Earnings',
          tabBarIcon: ({ focused }) => <TabBarIcon label="earnings" focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="profile/index"
        options={{
          title: 'Profile',
          tabBarIcon: ({ focused }) => <TabBarIcon label="profile" focused={focused} />,
        }}
      />
    </Tabs>
  );
}
