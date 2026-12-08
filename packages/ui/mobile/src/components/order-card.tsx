import { Pressable, Text, View } from 'react-native';
import { getOrderStatusLabel, type OrderCardProps } from '@org/app-core';
import { formatCurrency } from '@org/utils';
import { Button } from 'heroui-native/button';

/**
 * Order summary card for customer and merchant order lists.
 */
export function OrderCard({ order, onSelect, actionLabel, onAction }: OrderCardProps) {
  return (
    <Pressable
      onPress={() => onSelect?.(order.id)}
      className="border-divider rounded-2xl border bg-surface p-4"
    >
      <View className="flex-row items-start justify-between gap-3">
        <View className="flex-1 gap-1">
          <Text className="text-sm font-semibold text-foreground">
            Order #{order.id.slice(0, 8)}
          </Text>
          <Text className="text-xs text-muted">{getOrderStatusLabel(order.status)}</Text>
          <Text className="text-sm font-semibold text-foreground">
            {formatCurrency(order.totalAmount)}
          </Text>
        </View>

        {actionLabel && onAction ? (
          <Button size="sm" variant="secondary" onPress={() => onAction(order.id)}>
            {actionLabel}
          </Button>
        ) : null}
      </View>
    </Pressable>
  );
}
