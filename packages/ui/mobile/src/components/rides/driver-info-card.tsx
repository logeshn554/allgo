import { Text, View } from 'react-native';
import { Avatar } from '../primitives/avatar';
import { RatingStars } from '../primitives/rating-stars';

export interface DriverInfoCardProps {
  name: string;
  vehicleLabel?: string | null;
  rating?: number;
}

export function DriverInfoCard({ name, vehicleLabel, rating = 5 }: DriverInfoCardProps) {
  return (
    <View className="flex-row items-center gap-3.5 rounded-3xl border border-border bg-surface p-4 shadow-sm">
      <View className="rounded-full border-2 border-accent/25 p-0.5">
        <Avatar name={name} size="md" />
      </View>
      <View className="flex-1 gap-0.5">
        <Text className="text-base font-bold text-foreground" numberOfLines={1}>
          {name}
        </Text>
        {vehicleLabel ? (
          <Text className="text-xs font-medium text-muted" numberOfLines={1}>
            {vehicleLabel}
          </Text>
        ) : null}
      </View>
      <View className="rounded-full bg-warning/10 px-2.5 py-1">
        <RatingStars value={rating} />
      </View>
    </View>
  );
}
