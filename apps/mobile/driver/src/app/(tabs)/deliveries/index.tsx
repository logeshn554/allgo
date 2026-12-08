import type { ComponentProps } from 'react';
import { ScrollView } from 'react-native';
import { router } from 'expo-router';
import { DeliveryJobCard } from '@org/ui-mobile';

const SAMPLE_DELIVERIES: ComponentProps<typeof DeliveryJobCard>['job'][] = [
  {
    id: 'deliv-1001',
    orderId: 'order-901',
    partnerId: 'partner-1',
    status: 'accepted',
    payoutAmount: '160.00',
    estimatedDistanceKm: 4.2,
    pickupLatitude: 12.9716,
    pickupLongitude: 77.5946,
    dropoffLatitude: 12.9352,
    dropoffLongitude: 77.6245,
  },
  {
    id: 'deliv-1002',
    orderId: 'order-902',
    partnerId: 'partner-1',
    status: 'picked_up',
    payoutAmount: '210.00',
    estimatedDistanceKm: 5.8,
    pickupLatitude: 12.9784,
    pickupLongitude: 77.6408,
    dropoffLatitude: 12.9279,
    dropoffLongitude: 77.6271,
  },
];

export default function DriverDeliveriesScreen() {
  return (
    <ScrollView className="flex-1 bg-background" contentContainerClassName="gap-4 p-4">
      {SAMPLE_DELIVERIES.map((job) => (
        <DeliveryJobCard
          key={job.id}
          job={job}
          actions={[
            {
              label: 'Open Delivery',
              variant: 'primary',
              onPress: () => router.push(`/delivery/${job.id}`),
            },
          ]}
        />
      ))}
    </ScrollView>
  );
}
