import { Text, View } from 'react-native';
import { getRideStatusLabel, type TripStatusCardProps } from '@org/app-core';
import { formatCurrency } from '@org/utils';
import { Button } from 'heroui-native/button';

/**
 * Active ride trip status card with AllGo rounded-3xl styling, live status badge,
 * fare pill, and rounded-full cancel/safety actions.
 */
export function TripStatusCard({ trip, onCancel, onSafetyReport }: TripStatusCardProps) {
  return (
    <View className="gap-3.5 rounded-3xl border border-accent/25 bg-surface p-4 shadow-sm">
      <View className="flex-row items-center justify-between gap-2">
        <View className="gap-1">
          <View className="flex-row items-center gap-2">
            <View className="h-2 w-2 rounded-full bg-accent" />
            <Text className="text-base font-extrabold text-foreground">
              {getRideStatusLabel(trip.status)}
            </Text>
          </View>
          <Text className="text-xs font-medium text-muted">
            Trip #{trip.id.slice(0, 8).toUpperCase()}
          </Text>
        </View>
        <View className="rounded-2xl bg-accent/10 px-3 py-1.5">
          <Text className="text-base font-extrabold text-accent">
            {formatCurrency(trip.estimatedFare)}
          </Text>
        </View>
      </View>

      <View className="flex-row gap-2.5 pt-1">
        {onCancel ? (
          <Button
            size="sm"
            variant="tertiary"
            className="flex-1 rounded-full"
            onPress={onCancel}
          >
            Cancel Ride
          </Button>
        ) : null}
        {onSafetyReport ? (
          <Button
            size="sm"
            variant="danger-soft"
            className="rounded-full px-4"
            onPress={onSafetyReport}
          >
            Safety SOS
          </Button>
        ) : null}
      </View>
    </View>
  );
}
