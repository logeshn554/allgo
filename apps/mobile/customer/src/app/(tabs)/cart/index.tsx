import { router } from 'expo-router';
import { MobileHomePage } from '@org/ui-mobile';

export default function CustomerCartScreen() {
  return (
    <MobileHomePage
      title="Cart"
      subtitle="Review items before checkout"
      actionLabel="Proceed to Checkout"
      onAction={() => router.push('/checkout')}
    />
  );
}
