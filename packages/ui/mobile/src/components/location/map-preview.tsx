import { Text, View } from 'react-native';
import type { GeoPoint } from '@org/types';

export interface MapPreviewProps {
  point: GeoPoint | null;
  label?: string;
}

export function MapPreview({ point, label = 'Map Preview' }: MapPreviewProps) {
  return (
    <View className="border-border h-40 items-center justify-center gap-1 rounded-3xl border bg-surface shadow-sm p-4">
      <Text className="text-sm font-semibold text-foreground">{label}</Text>
      <Text className="text-xs text-muted">
        {point
          ? `${point.latitude.toFixed(4)}, ${point.longitude.toFixed(4)}`
          : 'Location not selected'}
      </Text>
    </View>
  );
}
