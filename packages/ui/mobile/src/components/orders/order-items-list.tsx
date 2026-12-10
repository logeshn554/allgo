import { Text, View } from 'react-native';
import { formatCurrency } from '@org/utils';

export interface OrderItemRow {
  id: string;
  name: string;
  quantity: number;
  unitPrice: string | number;
}

export interface OrderItemsListProps {
  items: OrderItemRow[];
  currency?: string;
}

export function OrderItemsList({ items, currency }: OrderItemsListProps) {
  return (
    <View className="border-border gap-2 rounded-3xl border bg-surface shadow-sm p-4">
      {items.map((item) => (
        <View key={item.id} className="flex-row items-center justify-between gap-2">
          <Text className="flex-1 text-sm text-foreground">
            {item.quantity}× {item.name}
          </Text>
          <Text className="text-sm font-medium text-foreground">
            {formatCurrency(item.unitPrice, currency)}
          </Text>
        </View>
      ))}
    </View>
  );
}
