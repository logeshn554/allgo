import { router } from 'expo-router';
import { MobileHomePage } from '@org/ui-mobile';

export default function DriverHomeScreen() {
  return (
    <MobileHomePage
      title="Driver Home"
      subtitle="Shift status, active route, and available jobs"
      actionLabel="View Deliveries"
      onAction={() => router.push('/(tabs)/deliveries')}
    />
  );
}
