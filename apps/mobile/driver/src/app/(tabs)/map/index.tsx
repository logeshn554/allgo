import { router } from 'expo-router';
import { MobileHomePage } from '@org/ui-mobile';

export default function DriverMapScreen() {
  return (
    <MobileHomePage
      title="Live Map"
      subtitle="Navigation and pickup zones"
      actionLabel="Back to Home"
      onAction={() => router.push('/(tabs)/home')}
    />
  );
}
