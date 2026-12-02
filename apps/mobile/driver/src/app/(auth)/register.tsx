import { router } from 'expo-router';
import { MobileHomePage } from '@org/ui-mobile';

export default function DriverRegisterScreen() {
  return (
    <MobileHomePage
      title="Driver Onboarding"
      subtitle="Submit your driver details on Allgo"
      actionLabel="Back to Login"
      onAction={() => router.back()}
    />
  );
}
