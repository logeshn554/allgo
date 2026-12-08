import { Pressable, Text, View } from 'react-native';
import { formatRideEstimateSummary, type RideEstimateCardProps } from '@org/app-core';

/**
 * Selectable ride fare estimate card.
 */
export function RideEstimateCard({ estimate, selected = false, onSelect }: RideEstimateCardProps) {
  const { title, fareLabel, etaLabel } = formatRideEstimateSummary(estimate);

  return (
    <Pressable
      onPress={() => onSelect(estimate.categoryId)}
      className={`rounded-2xl border p-4 ${
        selected ? 'border-accent bg-accent/10' : 'border-divider bg-surface'
      }`}
    >
      <View className="flex-row items-center justify-between gap-3">
        <View className="flex-1 gap-1">
          <Text className="text-base font-semibold text-foreground">{title}</Text>
          <Text className="text-xs text-muted">{etaLabel}</Text>
        </View>
        <Text className="text-base font-semibold text-foreground">{fareLabel}</Text>
      </View>
    </Pressable>
  );
}
