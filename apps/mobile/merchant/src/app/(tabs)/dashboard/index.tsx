import { router } from 'expo-router';
import { MobileHomePage } from '@org/ui-mobile';

export default function MerchantDashboardScreen() {
  return (
    <MobileHomePage
      title="Merchant Dashboard"
      subtitle="Today's sales, active orders, and store status"
      actionLabel="View Analytics"
      onAction={() => router.push('/analytics')}
    />
  );
}
