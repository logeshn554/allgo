import { router } from 'expo-router';
import { MobileHomePage } from '@org/ui-mobile';

export default function MerchantAccountScreen() {
  return (
    <MobileHomePage
      title="Merchant Account"
      subtitle="Payouts, staff access, and settings"
      actionLabel="Sign In"
      onAction={() => router.push('/(auth)/login')}
    />
  );
}
