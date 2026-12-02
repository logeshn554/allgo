import { router } from 'expo-router';
import { MobileHomePage } from '@org/ui-mobile';

export default function CustomerExploreScreen() {
  return (
    <MobileHomePage
      title="Explore"
      subtitle="Discover nearby merchants and featured items"
      actionLabel="View Sample Product"
      onAction={() => router.push('/products/featured')}
    />
  );
}
