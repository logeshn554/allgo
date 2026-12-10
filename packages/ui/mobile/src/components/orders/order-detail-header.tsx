import { Text, View } from 'react-native';
import type { OrderSummary } from '@org/types';
import { MoneyText } from '../primitives/money-text';
import { StatusBadge } from '../primitives/status-badge';

export interface OrderDetailHeaderProps {
  order: OrderSummary;
}

export function OrderDetailHeader({ order }: OrderDetailHeaderProps) {
  return (
    <View className="border-border flex-row items-center justify-between gap-3 rounded-3xl border bg-surface shadow-sm p-4">
      <View className="gap-1">
        <Text className="text-base font-bold text-foreground">#{order.orderNumber}</Text>
        <StatusBadge kind="order" status={order.status} />
      </View>
      <MoneyText amount={order.totalAmount} currency={order.currency} className="text-lg font-bold text-foreground" />
    </View>
  );
}
