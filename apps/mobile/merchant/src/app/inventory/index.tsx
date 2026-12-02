import { router } from 'expo-router';
import { MobileHomePage } from '@org/ui-mobile';

export default function MerchantInventoryScreen() {
  return (
    <MobileHomePage
      title="Inventory"
      subtitle="Track stock levels and low-stock alerts"
      actionLabel="Back to Products"
      onAction={() => router.replace('/(tabs)/products')}
    />
  );
}
