import { Pressable, Text, View } from 'react-native';
import type { StoreCardProps } from '@org/app-core';
import { Button } from 'heroui-native/button';

/**
 * Store summary card for mobile discovery feeds.
 */
export function StoreCard({ store, onSelect, onFollow, isFollowing = false }: StoreCardProps) {
  return (
    <Pressable
      onPress={() => onSelect(store.storeId)}
      accessibilityRole="button"
      accessibilityLabel={`Open ${store.storeName}`}
      className="border-divider min-h-11 rounded-2xl border bg-surface p-4"
    >
      <View className="flex-row items-start justify-between gap-3">
        <View className="flex-1 gap-1">
          <Text className="text-base font-semibold text-foreground" numberOfLines={1}>
            {store.storeName}
          </Text>
          {store.brandName ? (
            <Text className="text-xs tracking-wide text-muted uppercase">{store.brandName}</Text>
          ) : null}
          <Text className="text-xs text-muted">
            {store.distanceKm.toFixed(1)} km away •{' '}
            {store.isOpen ? 'Open now' : 'Currently closed'}
          </Text>
        </View>

        {onFollow ? (
          <Button
            size="sm"
            variant={isFollowing ? 'secondary' : 'tertiary'}
            onPress={() => onFollow(store.storeId)}
          >
            {isFollowing ? 'Following' : 'Follow'}
          </Button>
        ) : null}
      </View>
    </Pressable>
  );
}
