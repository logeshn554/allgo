import { router, useLocalSearchParams } from 'expo-router';
import { MobileHomePage } from '@org/ui-mobile';

export default function DeliveryDetailsScreen() {
  const { deliveryId } = useLocalSearchParams<{ deliveryId: string }>();

  return (
    <MobileHomePage
      title={`Delivery: ${deliveryId ?? 'Unknown'}`}
      subtitle="Pickup, drop-off, and proof of delivery"
      actionLabel="Back to Deliveries"
      onAction={() => router.replace('/(tabs)/deliveries')}
    />
  );
}
