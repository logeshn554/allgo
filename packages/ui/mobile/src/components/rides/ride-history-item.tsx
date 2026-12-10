import { Pressable, Text, View } from 'react-native';
import type { RideTripSummary } from '@org/types';
import { MoneyText } from '../primitives/money-text';
import { StatusBadge } from '../primitives/status-badge';

export interface RideHistoryItemProps {
  trip: RideTripSummary;
  onPress?: (tripId: string) => void;
}

export function RideHistoryItem({ trip, onPress }: RideHistoryItemProps) {
  return (
    <Pressable
      onPress={() => onPress?.(trip.id)}
      accessibilityRole="button"
      accessibilityLabel={`Ride from ${trip.pickupAddress} to ${trip.dropoffAddress}`}
      className="border-border min-h-11 gap-1.5 rounded-3xl border bg-surface shadow-sm p-4"
    >
      <View className="flex-row items-center justify-between gap-2">
        <StatusBadge kind="ride" status={trip.status} />
        <MoneyText amount={trip.finalFare ?? trip.estimatedFare} currency={trip.currency} />
      </View>
      <Text className="text-sm font-medium text-foreground" numberOfLines={1}>
        {trip.pickupAddress} → {trip.dropoffAddress}
      </Text>
    </Pressable>
  );
}
