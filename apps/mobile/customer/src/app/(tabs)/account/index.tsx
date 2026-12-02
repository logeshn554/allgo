import { router } from 'expo-router';
import { MobileHomePage } from '@org/ui-mobile';

export default function CustomerAccountScreen() {
  return (
    <MobileHomePage
      title="Account"
      subtitle="Manage profile, addresses, and orders"
      actionLabel="Sign In"
      onAction={() => router.push('/(auth)/login')}
    />
  );
}
