import { router } from 'expo-router';
import { MobileHomePage } from '@org/ui-mobile';

export default function MerchantProductsScreen() {
  return (
    <MobileHomePage
      title="Products"
      subtitle="Manage catalog items and pricing"
      actionLabel="Manage Inventory"
      onAction={() => router.push('/inventory')}
    />
  );
}
