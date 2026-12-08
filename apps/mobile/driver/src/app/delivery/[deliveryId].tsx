import { useState } from 'react';
import { ScrollView } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import {
  AddressSummary,
  DeliveryActionBar,
  MapPreview,
  NavigateButton,
  ProofOfDeliveryForm,
  useToast,
} from '@org/ui-mobile';

const DROPOFF_POINT = {
  latitude: 12.9352,
  longitude: 77.6245,
};

export default function DeliveryDetailsScreen() {
  const { deliveryId } = useLocalSearchParams<{ deliveryId: string }>();
  const [isPickedUp, setIsPickedUp] = useState(false);
  const { showToast } = useToast();

  return (
    <ScrollView className="flex-1 bg-background" contentContainerClassName="gap-4 p-4">
      <MapPreview
        point={DROPOFF_POINT}
        label={`Delivery #${deliveryId ?? 'active'}`}
      />

      <AddressSummary
        label="Pickup"
        addressLine1="100 Feet Road, Indiranagar"
        city="Bengaluru"
      />

      <AddressSummary
        label="Drop-off"
        addressLine1="80 Feet Road, Koramangala"
        city="Bengaluru"
      />

      <NavigateButton
        destination={DROPOFF_POINT}
        label="Navigate to Stop"
        onPress={() => {
          showToast({ title: 'Opening navigation', tone: 'info' });
        }}
      />

      <DeliveryActionBar
        primaryLabel={isPickedUp ? 'Arrived at Drop-off' : 'Confirm Pickup'}
        onPrimary={() => {
          setIsPickedUp(true);
          showToast({
            title: isPickedUp ? 'Arrived at drop-off' : 'Pickup confirmed',
            tone: 'success',
          });
        }}
        onReportIssue={() => {
          showToast({ title: 'Issue reported to support', tone: 'warning' });
        }}
      />

      <ProofOfDeliveryForm
        onSubmit={() => {
          showToast({ title: 'Delivery completed', tone: 'success' });
          router.replace('/(tabs)/deliveries');
        }}
      />
    </ScrollView>
  );
}
