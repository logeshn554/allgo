import { router } from 'expo-router';
import { MobileHomePage } from '@org/ui-mobile';

export default function DriverProfileScreen() {
  return (
    <MobileHomePage
      title="Driver Profile"
      subtitle="Vehicle details, documents, and account settings"
      actionLabel="Sign In"
      onAction={() => router.push('/(auth)/login')}
    />
  );
}
