import { ScrollView } from 'react-native';
import {
  AddressSummary,
  MapPreview,
  NavigateButton,
  useToast,
} from '@org/ui-mobile';

const PICKUP_POINT = {
  latitude: 12.9716,
  longitude: 77.5946,
};

export default function DriverMapScreen() {
  const { showToast } = useToast();

  return (
    <ScrollView className="flex-1 bg-background" contentContainerClassName="gap-4 p-4">
      <MapPreview point={PICKUP_POINT} label="Active Pickup Zone" />

      <AddressSummary
        label="Next Pickup"
        addressLine1="100 Feet Road, Indiranagar"
        city="Bengaluru"
      />

      <NavigateButton
        destination={PICKUP_POINT}
        label="Start Navigation"
        onPress={(destination) => {
          showToast({
            title: 'Navigation started',
            description: `${destination.latitude.toFixed(4)}, ${destination.longitude.toFixed(4)}`,
            tone: 'info',
          });
        }}
      />
    </ScrollView>
  );
}
