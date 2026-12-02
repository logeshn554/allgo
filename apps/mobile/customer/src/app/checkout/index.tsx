import { router } from 'expo-router';
import { MobileHomePage } from '@org/ui-mobile';

export default function CheckoutScreen() {
  return (
    <MobileHomePage
      title="Checkout"
      subtitle="Confirm delivery address and payment"
      actionLabel="Back to Home"
      onAction={() => router.replace('/(tabs)/home')}
    />
  );
}
