import { router } from 'expo-router';
import { MobileHomePage } from '@org/ui-mobile';

export default function MerchantLoginScreen() {
  return (
    <MobileHomePage
      title="Merchant Sign In"
      subtitle="Access your Allgo merchant portal"
      actionLabel="Register Store"
      onAction={() => router.push('/(auth)/register')}
    />
  );
}
