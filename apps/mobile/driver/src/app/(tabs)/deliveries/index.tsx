import { router } from 'expo-router';
import { MobileHomePage } from '@org/ui-mobile';

export default function DriverDeliveriesScreen() {
  return (
    <MobileHomePage
      title="Deliveries"
      subtitle="Assigned pickups and drop-offs"
      actionLabel="Open Sample Delivery"
      onAction={() => router.push('/delivery/active')}
    />
  );
}
