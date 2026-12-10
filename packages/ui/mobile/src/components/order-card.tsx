import { Pressable, Text, View } from 'react-native';
import { getOrderStatusLabel, type OrderCardProps } from '@org/app-core';
import { formatCurrency } from '@org/utils';
import { Button } from 'heroui-native/button';

function getOrderTone(status: string): { bg: string; text: string } {
  const s = status.toUpperCase();
  if (s.includes('DELIVERED') || s.includes('COMPLETED')) {
    return { bg: 'bg-success/15', text: 'text-success' };
  }
  if (s.includes('CANCEL') || s.includes('REJECT') || s.includes('FAIL')) {
    return { bg: 'bg-danger/15', text: 'text-danger' };
  }
  if (s.includes('PENDING') || s.includes('PREPAR')) {
    return { bg: 'bg-warning/15', text: 'text-warning' };
  }
  return { bg: 'bg-accent/15', text: 'text-accent' };
}

/**
 * Order summary card for customer and merchant order lists.
 * Styled in AllGo elevated rounded-3xl card layout with status badge pill and rounded-full CTA.
 */
export function OrderCard({ order, onSelect, actionLabel, onAction }: OrderCardProps) {
  const tone = getOrderTone(order.status);

  return (
    <Pressable
      onPress={() => onSelect?.(order.id)}
      className="rounded-3xl border border-border bg-surface p-4 shadow-sm active:opacity-90"
    >
      <View className="flex-row items-start justify-between gap-3">
        <View className="flex-1 gap-1.5">
          <View className="flex-row flex-wrap items-center gap-2">
            <Text className="text-sm font-bold text-foreground">
              Order #{order.id.slice(0, 8).toUpperCase()}
            </Text>
            <View className={`rounded-full px-2.5 py-0.5 ${tone.bg}`}>
              <Text className={`text-[11px] font-semibold ${tone.text}`}>
                {getOrderStatusLabel(order.status)}
              </Text>
            </View>
          </View>

          <Text className="text-lg font-extrabold text-foreground">
            {formatCurrency(order.totalAmount)}
          </Text>
        </View>

        {actionLabel && onAction ? (
          <Button
            size="sm"
            variant="primary"
            className="rounded-full px-4"
            onPress={() => onAction(order.id)}
          >
            {actionLabel}
          </Button>
        ) : null}
      </View>
    </Pressable>
  );
}
