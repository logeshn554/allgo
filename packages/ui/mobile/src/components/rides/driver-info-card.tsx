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
    <View className="border-divider flex-row items-center gap-3 rounded-2xl border bg-surface p-4">
      <Avatar name={name} size="md" />
      <View className="flex-1 gap-0.5">
        <Text className="text-sm font-semibold text-foreground">{name}</Text>
        {vehicleLabel ? <Text className="text-xs text-muted">{vehicleLabel}</Text> : null}
      </View>
      <RatingStars value={rating} />
    </View>
  );
}
