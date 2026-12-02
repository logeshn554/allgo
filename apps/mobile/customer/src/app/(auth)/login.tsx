import { router } from 'expo-router';
import { MobileHomePage } from '@org/ui-mobile';

export default function CustomerLoginScreen() {
  return (
    <MobileHomePage
      title="Customer Sign In"
      subtitle="Access your Allgo customer account"
      actionLabel="Create Account"
      onAction={() => router.push('/(auth)/register')}
    />
  );
}
