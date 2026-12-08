import { Text, View } from 'react-native';
import type { PriceSummaryProps } from '@org/app-core';
import { formatCurrency } from '@org/utils';

/**
 * Itemized price breakdown for mobile carts and order summaries.
 */
export function PriceSummary({ summary, currency }: PriceSummaryProps) {
  return (
    <View className="border-divider gap-2 rounded-xl border bg-surface p-4">
      <View className="flex-row items-center justify-between">
        <Text className="text-sm text-muted">Subtotal</Text>
        <Text className="text-sm text-foreground">
          {formatCurrency(summary.subtotal, currency)}
        </Text>
      </View>
      <View className="flex-row items-center justify-between">
        <Text className="text-sm text-muted">Delivery Fee</Text>
        <Text className="text-sm text-foreground">
          {formatCurrency(summary.deliveryFee, currency)}
        </Text>
      </View>
      <View className="flex-row items-center justify-between">
        <Text className="text-sm text-muted">Tax</Text>
        <Text className="text-sm text-foreground">
          {formatCurrency(summary.taxAmount, currency)}
        </Text>
      </View>
      {summary.discountAmount > 0 ? (
        <View className="flex-row items-center justify-between">
          <Text className="text-sm text-success">Discount</Text>
          <Text className="text-sm font-medium text-success">
            -{formatCurrency(summary.discountAmount, currency)}
          </Text>
        </View>
      ) : null}
      <View className="bg-divider my-1 h-px" />
      <View className="flex-row items-center justify-between">
        <Text className="text-base font-semibold text-foreground">Total</Text>
        <Text className="text-base font-semibold text-foreground">
          {formatCurrency(summary.totalAmount, currency)}
        </Text>
      </View>
    </View>
  );
}
