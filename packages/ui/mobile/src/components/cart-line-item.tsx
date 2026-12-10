import { Pressable, Text, View } from 'react-native';
import type { CartLineItemProps } from '@org/app-core';
import { formatCurrency } from '@org/utils';

/**
 * Single cart line item with AllGo rounded-3xl card styling and pill quantity controls.
 */
export function CartLineItem({ item, onUpdateQuantity, onRemove }: CartLineItemProps) {
  return (
    <View className="flex-row items-center justify-between gap-3 rounded-3xl border border-border bg-surface p-3.5 shadow-sm">
      <View className="flex-1 gap-0.5">
        <Text className="text-sm font-bold text-foreground" numberOfLines={1}>
          {item.name}
        </Text>
        <Text className="text-xs font-semibold text-accent">
          {formatCurrency(item.unitPrice)} × {item.quantity}
        </Text>
        {item.notes ? (
          <Text className="text-xs text-muted italic" numberOfLines={1}>
            {item.notes}
          </Text>
        ) : null}
      </View>

      <View className="flex-row items-center gap-2">
        <View className="flex-row items-center gap-1 rounded-full border border-accent/25 bg-accent/10 p-1">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Decrease ${item.name} quantity`}
            onPress={() => onUpdateQuantity(Math.max(1, item.quantity - 1))}
            className="h-6 w-6 items-center justify-center rounded-full bg-surface"
          >
            <Text className="text-sm font-bold text-accent">−</Text>
          </Pressable>
          <Text className="min-w-6 text-center text-xs font-extrabold text-foreground">
            {item.quantity}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Increase ${item.name} quantity`}
            onPress={() => onUpdateQuantity(item.quantity + 1)}
            className="h-6 w-6 items-center justify-center rounded-full bg-accent"
          >
            <Text className="text-sm font-bold text-white">+</Text>
          </Pressable>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Remove ${item.name}`}
          onPress={onRemove}
          className="rounded-full bg-danger/10 px-2.5 py-1"
        >
          <Text className="text-[11px] font-semibold text-danger">Remove</Text>
        </Pressable>
      </View>
    </View>
  );
}
