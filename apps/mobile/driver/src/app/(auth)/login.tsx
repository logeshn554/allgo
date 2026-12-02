import { router } from 'expo-router';
import { MobileHomePage } from '@org/ui-mobile';

export default function DriverLoginScreen() {
  return (
    <MobileHomePage
      title="Driver Sign In"
      subtitle="Access your Allgo driver account"
      actionLabel="Apply to Drive"
      onAction={() => router.push('/(auth)/register')}
    />
  );
}
