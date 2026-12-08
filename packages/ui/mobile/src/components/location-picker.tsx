import { Text, TextInput, View } from 'react-native';
import type { LocationPickerProps } from '@org/app-core';
import { Button } from 'heroui-native/button';

/**
 * Location input with current-location action for mobile ride and delivery flows.
 */
export function LocationPicker({
  value,
  address,
  onChange,
  onUseCurrentLocation,
  isLocating = false,
}: LocationPickerProps) {
  return (
    <View className="border-divider gap-2 rounded-xl border bg-surface p-3.5">
      <TextInput
        value={address ?? ''}
        onChangeText={(text) => {
          if (value) {
            onChange(value, text);
          }
        }}
        placeholder="Enter address or location"
        className="border-divider rounded-lg border bg-background px-3 py-2 text-sm text-foreground"
      />
      <View className="flex-row items-center justify-between gap-2">
        <Text className="text-xs text-muted">
          {value ? `${value.latitude.toFixed(4)}, ${value.longitude.toFixed(4)}` : 'No coordinates'}
        </Text>
        <Button size="sm" variant="tertiary" isDisabled={isLocating} onPress={onUseCurrentLocation}>
          {isLocating ? 'Locating...' : 'Use Current Location'}
        </Button>
      </View>
    </View>
  );
}
