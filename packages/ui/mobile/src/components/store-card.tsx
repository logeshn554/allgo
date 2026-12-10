import { Pressable, Text, View } from 'react-native';
import type { StoreCardProps } from '@org/app-core';
import { Button } from 'heroui-native/button';

/**
 * Store summary card for mobile discovery feeds.
 * Styled in AllGo's elevated rounded-3xl card language with live open/closed pill
 * and rounded-full follow CTA.
 */
export function StoreCard({ store, onSelect, onFollow, isFollowing = false }: StoreCardProps) {
  const initial = (store.storeName || 'S').trim().charAt(0).toUpperCase();

  return (
    <Pressable
      onPress={() => onSelect(store.storeId)}
      accessibilityRole="button"
      accessibilityLabel={`Open ${store.storeName}`}
      className="min-h-11 rounded-3xl border border-border bg-surface p-4 shadow-sm active:opacity-90"
    >
      <View className="flex-row items-center justify-between gap-3">
        <View className="h-12 w-12 items-center justify-center rounded-2xl bg-accent/10">
          <Text className="text-lg font-extrabold text-accent">{initial}</Text>
        </View>

        <View className="flex-1 gap-1">
          <View className="flex-row items-center gap-2">
            <Text className="flex-1 text-base font-bold text-foreground" numberOfLines={1}>
              {store.storeName}
            </Text>
          </View>

          {store.brandName ? (
            <Text className="text-[11px] font-semibold tracking-wider text-muted uppercase" numberOfLines={1}>
              {store.brandName}
            </Text>
          ) : null}

          <View className="mt-0.5 flex-row flex-wrap items-center gap-2">
            <View
              className={
                store.isOpen
                  ? 'flex-row items-center gap-1 rounded-full bg-success/15 px-2.5 py-0.5'
                  : 'flex-row items-center gap-1 rounded-full bg-danger/10 px-2.5 py-0.5'
              }
            >
              <View
                className={
                  store.isOpen ? 'h-1.5 w-1.5 rounded-full bg-success' : 'h-1.5 w-1.5 rounded-full bg-danger'
                }
              />
              <Text
                className={
                  store.isOpen
                    ? 'text-[11px] font-semibold text-success'
                    : 'text-[11px] font-semibold text-danger'
                }
              >
                {store.isOpen ? 'Open' : 'Closed'}
              </Text>
            </View>

            <View className="rounded-full bg-background px-2.5 py-0.5">
              <Text className="text-[11px] font-medium text-muted">
                {store.distanceKm.toFixed(1)} km
              </Text>
            </View>
          </View>
        </View>

        {onFollow ? (
          <Button
            size="sm"
            variant={isFollowing ? 'secondary' : 'primary'}
            className="rounded-full px-3.5"
            onPress={() => onFollow(store.storeId)}
          >
            {isFollowing ? 'Following' : 'Follow'}
          </Button>
        ) : null}
      </View>
    </Pressable>
  );
}
