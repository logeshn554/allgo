import { router } from 'expo-router';
import { MobileHomePage } from '@org/ui-mobile';

export default function CustomerRegisterScreen() {
  return (
    <MobileHomePage
      title="Create Customer Account"
      subtitle="Join Allgo for quick delivery"
      actionLabel="Back to Login"
      onAction={() => router.back()}
    />
  );
}
