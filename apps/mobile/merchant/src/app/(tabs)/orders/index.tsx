import { router } from 'expo-router';
import { MobileHomePage } from '@org/ui-mobile';

export default function MerchantOrdersScreen() {
  return (
    <MobileHomePage
      title="Orders"
      subtitle="Manage incoming and active orders"
      actionLabel="Back to Dashboard"
      onAction={() => router.push('/(tabs)/dashboard')}
    />
  );
}
