import { router } from 'expo-router';
import { MobileHomePage } from '@org/ui-mobile';

export default function CustomerHomeScreen() {
  return (
    <MobileHomePage
      title="Allgo Customer"
      subtitle="Browse stores, products, and fast deliveries"
      actionLabel="Explore Catalog"
      onAction={() => router.push('/(tabs)/explore')}
    />
  );
}
