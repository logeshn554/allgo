import { router, useLocalSearchParams } from 'expo-router';
import { MobileHomePage } from '@org/ui-mobile';

export default function ProductDetailsScreen() {
  const { productId } = useLocalSearchParams<{ productId: string }>();

  return (
    <MobileHomePage
      title={`Product: ${productId ?? 'Unknown'}`}
      subtitle="Product details and options"
      actionLabel="Go to Cart"
      onAction={() => router.push('/(tabs)/cart')}
    />
  );
}
