import { Text, View } from 'react-native';
import type { OfferBadgeProps } from '@org/app-core';

/**
 * Compact promotional offer badge for mobile commerce cards.
 */
export function OfferBadge({ title, discountLabel, code }: OfferBadgeProps) {
  return (
    <View className="flex-row items-center gap-2 self-start rounded-full border border-accent/30 bg-accent/10 px-3 py-1">
      <Text className="text-xs font-semibold text-accent">{discountLabel}</Text>
      <Text className="text-xs text-foreground" numberOfLines={1}>
        {title}
      </Text>
      {code ? (
        <View className="rounded bg-background/80 px-1.5 py-0.5">
          <Text className="text-[10px] font-semibold text-muted uppercase">{code}</Text>
        </View>
      ) : null}
    </View>
  );
}
