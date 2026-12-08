import { Text, View } from 'react-native';
import { getRideStatusLabel, type TripStatusCardProps } from '@org/app-core';
import { formatCurrency } from '@org/utils';
import { Button } from 'heroui-native/button';

/**
 * Active ride trip status card with cancel and safety actions.
 */
export function TripStatusCard({ trip, onCancel, onSafetyReport }: TripStatusCardProps) {
  return (
    <View className="border-divider gap-3 rounded-2xl border bg-surface p-4">
      <View className="flex-row items-center justify-between">
        <Text className="text-base font-semibold text-foreground">
          {getRideStatusLabel(trip.status)}
        </Text>
        <Text className="text-sm font-semibold text-foreground">
          {formatCurrency(trip.estimatedFare)}
        </Text>
      </View>

      <Text className="text-xs text-muted">Trip #{trip.id.slice(0, 8)}</Text>

      <View className="flex-row gap-2 pt-1">
        {onCancel ? (
          <Button size="sm" variant="tertiary" onPress={onCancel}>
            Cancel Ride
          </Button>
        ) : null}
        {onSafetyReport ? (
          <Button size="sm" variant="danger-soft" onPress={onSafetyReport}>
            Safety
          </Button>
        ) : null}
      </View>
    </View>
  );
}
