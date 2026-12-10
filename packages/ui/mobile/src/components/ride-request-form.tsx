import { Text, View } from 'react-native';
import type { RideRequestFormProps } from '@org/app-core';
import { Button } from 'heroui-native/button';
import { LocationPicker } from './location-picker';

/**
 * Mobile ride request form for pickup, dropoff, and fare estimation.
 */
export function RideRequestForm({
  categories,
  pickup,
  dropoff,
  onPickupChange,
  onDropoffChange,
  onEstimate,
  isEstimating = false,
}: RideRequestFormProps) {
  return (
    <View className="border-border gap-4 rounded-3xl border bg-surface shadow-sm p-4">
      <View className="gap-1.5">
        <Text className="text-xs font-semibold tracking-wide text-muted uppercase">Pickup</Text>
        <LocationPicker
          value={pickup}
          onChange={(point, addr) => onPickupChange(point, addr ?? '')}
          onUseCurrentLocation={() => {
            if (pickup) onPickupChange(pickup, 'Current Location');
          }}
        />
      </View>

      <View className="gap-1.5">
        <Text className="text-xs font-semibold tracking-wide text-muted uppercase">Dropoff</Text>
        <LocationPicker
          value={dropoff}
          onChange={(point, addr) => onDropoffChange(point, addr ?? '')}
          onUseCurrentLocation={() => {
            if (dropoff) onDropoffChange(dropoff, 'Current Location');
          }}
        />
      </View>

      {categories.length > 0 ? (
        <View className="flex-row flex-wrap gap-2">
          {categories.map((cat) => (
            <View
              key={cat.id}
              className="border-border rounded-full border bg-background px-3 py-1"
            >
              <Text className="text-xs font-medium text-foreground">{cat.name}</Text>
            </View>
          ))}
        </View>
      ) : null}

      <Button isDisabled={!pickup || !dropoff || isEstimating} onPress={onEstimate}>
        {isEstimating ? 'Estimating...' : 'Get Fare Estimate'}
      </Button>
    </View>
  );
}
