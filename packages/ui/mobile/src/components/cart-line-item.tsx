import { Text, View } from 'react-native';
import type { CartLineItemProps } from '@org/app-core';
import { formatCurrency } from '@org/utils';
import { Button } from 'heroui-native/button';

/**
 * Single cart line item with quantity controls and removal action.
 */
export function CartLineItem({ item, onUpdateQuantity, onRemove }: CartLineItemProps) {
  return (
    <View className="border-divider flex-row items-center justify-between gap-3 rounded-xl border bg-surface p-3">
      <View className="flex-1 gap-0.5">
        <Text className="text-sm font-semibold text-foreground" numberOfLines={1}>
          {item.name}
        </Text>
        <Text className="text-xs text-muted">
          {formatCurrency(item.unitPrice)} × {item.quantity}
        </Text>
        {item.notes ? (
          <Text className="text-xs text-muted italic" numberOfLines={1}>
            {item.notes}
          </Text>
        ) : null}
      </View>

      <View className="flex-row items-center gap-1.5">
        <Button
          size="sm"
          variant="tertiary"
          onPress={() => onUpdateQuantity(Math.max(1, item.quantity - 1))}
        >
          -
        </Button>
        <Text className="min-w-6 text-center text-sm font-medium text-foreground">
          {item.quantity}
        </Text>
        <Button size="sm" variant="tertiary" onPress={() => onUpdateQuantity(item.quantity + 1)}>
          +
        </Button>
        <Button size="sm" variant="ghost" onPress={onRemove}>
          Remove
        </Button>
      </View>
    </View>
  );
}
