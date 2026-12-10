import { Pressable, Text, View } from 'react-native';
import type { CatalogItemCardProps } from '@org/app-core';
import { formatCurrency } from '@org/utils';
import { Button } from 'heroui-native/button';

/**
 * Catalog item card with AllGo rounded-3xl styling, bold price emphasis,
 * and pill-shaped Add / quantity stepper controls.
 */
export function CatalogItemCard({
  item,
  quantityInCart = 0,
  onAdd,
  onUpdateQuantity,
}: CatalogItemCardProps) {
  return (
    <View className="rounded-3xl border border-border bg-surface p-4 shadow-sm">
      <View className="flex-row items-center justify-between gap-3">
        <View className="flex-1 gap-1">
          <Text className="text-base font-bold text-foreground" numberOfLines={1}>
            {item.name}
          </Text>
          {item.description ? (
            <Text className="text-xs leading-4 text-muted" numberOfLines={2}>
              {item.description}
            </Text>
          ) : null}
          <View className="mt-1.5 flex-row items-center gap-2">
            <Text className="text-base font-extrabold text-accent">
              {formatCurrency(item.basePrice)}
            </Text>
            {!item.isAvailable ? (
              <View className="rounded-full bg-danger/10 px-2.5 py-0.5">
                <Text className="text-[11px] font-semibold text-danger">Out of stock</Text>
              </View>
            ) : null}
          </View>
        </View>

        <View className="items-end justify-center">
          {!item.isAvailable ? (
            <View className="rounded-full border border-danger/20 bg-danger/10 px-3 py-1.5">
              <Text className="text-xs font-semibold text-danger">Unavailable</Text>
            </View>
          ) : quantityInCart > 0 && onUpdateQuantity ? (
            <View className="flex-row items-center gap-1 rounded-full border border-accent/25 bg-accent/10 p-1">
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Decrease ${item.name} quantity`}
                onPress={() => onUpdateQuantity(item.id, Math.max(0, quantityInCart - 1))}
                className="h-7 w-7 items-center justify-center rounded-full bg-surface"
              >
                <Text className="text-base font-bold text-accent">−</Text>
              </Pressable>
              <Text className="min-w-7 text-center text-sm font-extrabold text-foreground">
                {quantityInCart}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Increase ${item.name} quantity`}
                onPress={() => onUpdateQuantity(item.id, quantityInCart + 1)}
                className="h-7 w-7 items-center justify-center rounded-full bg-accent"
              >
                <Text className="text-base font-bold text-white">+</Text>
              </Pressable>
            </View>
          ) : (
            <Button size="sm" className="rounded-full px-4" onPress={() => onAdd(item.id)}>
              Add +
            </Button>
          )}
        </View>
      </View>
    </View>
  );
}
