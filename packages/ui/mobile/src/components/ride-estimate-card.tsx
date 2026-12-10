import { Pressable, Text, View } from 'react-native';
import { formatRideEstimateSummary, type RideEstimateCardProps } from '@org/app-core';

/**
 * Selectable ride fare estimate card styled in AllGo rounded-3xl card language.
 */
export function RideEstimateCard({ estimate, selected = false, onSelect }: RideEstimateCardProps) {
  const { title, fareLabel, etaLabel } = formatRideEstimateSummary(estimate);

  return (
    <Pressable
      onPress={() => onSelect(estimate.categoryId)}
      className={`rounded-3xl border p-4 shadow-sm ${
        selected ? 'border-accent bg-accent/10' : 'border-border bg-surface'
      }`}
    >
      <View className="flex-row items-center justify-between gap-3">
        <View className="flex-1 gap-1">
          <View className="flex-row items-center gap-2">
            <View
              className={
                selected
                  ? 'h-2.5 w-2.5 rounded-full bg-accent'
                  : 'h-2.5 w-2.5 rounded-full bg-border'
              }
            />
            <Text className="text-base font-bold text-foreground">{title}</Text>
          </View>
          <Text className="text-xs font-medium text-muted">{etaLabel}</Text>
        </View>
        <View
          className={
            selected ? 'rounded-2xl bg-accent px-3 py-1.5' : 'rounded-2xl bg-background px-3 py-1.5'
          }
        >
          <Text
            className={
              selected ? 'text-base font-extrabold text-white' : 'text-base font-extrabold text-foreground'
            }
          >
            {fareLabel}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}
