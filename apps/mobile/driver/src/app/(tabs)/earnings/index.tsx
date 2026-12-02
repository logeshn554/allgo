import { router } from 'expo-router';
import { MobileHomePage } from '@org/ui-mobile';

export default function DriverEarningsScreen() {
  return (
    <MobileHomePage
      title="Earnings"
      subtitle="Daily payouts, tips, and trip summaries"
      actionLabel="View Deliveries"
      onAction={() => router.push('/(tabs)/deliveries')}
    />
  );
}
