import { router } from 'expo-router';
import { MobileHomePage } from '@org/ui-mobile';

export default function MerchantAnalyticsScreen() {
  return (
    <MobileHomePage
      title="Analytics"
      subtitle="Revenue, order volume, and conversion trends"
      actionLabel="Back to Dashboard"
      onAction={() => router.replace('/(tabs)/dashboard')}
    />
  );
}
