import { Text, View } from 'react-native';
import type { CatalogItemCardProps } from '@org/app-core';
import { formatCurrency } from '@org/utils';
import { Button } from 'heroui-native/button';

/**
 * Catalog item card with add-to-cart and quantity stepper controls.
 */
export function CatalogItemCard({
  item,
  quantityInCart = 0,
  onAdd,
  onUpdateQuantity,
}: CatalogItemCardProps) {
  return (
    <View className="border-divider rounded-2xl border bg-surface p-4">
      <View className="flex-row items-start justify-between gap-3">
        <View className="flex-1 gap-1">
          <Text className="text-base font-semibold text-foreground" numberOfLines={1}>
            {item.name}
          </Text>
          {item.description ? (
            <Text className="text-xs text-muted" numberOfLines={2}>
              {item.description}
            </Text>
          ) : null}
          <Text className="mt-1 text-sm font-semibold text-foreground">
            {formatCurrency(item.basePrice)}
          </Text>
        </View>

        <View className="items-end justify-center">
          {!item.isAvailable ? (
            <View className="rounded-full bg-danger/10 px-2.5 py-1">
              <Text className="text-xs font-medium text-danger">Unavailable</Text>
            </View>
          ) : quantityInCart > 0 && onUpdateQuantity ? (
            <View className="flex-row items-center gap-2">
              <Button
                size="sm"
                variant="tertiary"
                onPress={() => onUpdateQuantity(item.id, Math.max(0, quantityInCart - 1))}
              >
                -
              </Button>
              <Text className="min-w-6 text-center text-sm font-semibold text-foreground">
                {quantityInCart}
              </Text>
              <Button
                size="sm"
                variant="tertiary"
                onPress={() => onUpdateQuantity(item.id, quantityInCart + 1)}
              >
                +
              </Button>
            </View>
          ) : (
            <Button size="sm" onPress={() => onAdd(item.id)}>
              Add
            </Button>
          )}
        </View>
      </View>
    </View>
  );
}
