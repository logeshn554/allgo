import { router } from 'expo-router';
import { MobileHomePage } from '@org/ui-mobile';

export default function MerchantStoreScreen() {
  return (
    <MobileHomePage
      title="Store"
      subtitle="Configure store hours, pickup, and delivery zones"
      actionLabel="View Orders"
      onAction={() => router.push('/(tabs)/orders')}
    />
  );
}
