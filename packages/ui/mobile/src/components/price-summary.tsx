import { Text, View } from 'react-native';
import type { PriceSummaryProps } from '@org/app-core';
import { formatCurrency } from '@org/utils';

/**
 * Itemized price breakdown for mobile carts and order summaries.
 * Styled in AllGo elevated rounded-3xl card layout with highlighted total row.
 */
export function PriceSummary({ summary, currency }: PriceSummaryProps) {
  return (
    <View className="gap-2.5 rounded-3xl border border-border bg-surface p-4 shadow-sm">
      <Text className="text-xs font-bold tracking-wider text-muted uppercase">
        Bill Summary
      </Text>
      <View className="flex-row items-center justify-between">
        <Text className="text-sm text-muted">Subtotal</Text>
        <Text className="text-sm font-medium text-foreground">
          {formatCurrency(summary.subtotal, currency)}
        </Text>
      </View>
      <View className="flex-row items-center justify-between">
        <Text className="text-sm text-muted">Delivery Fee</Text>
        <Text className="text-sm font-medium text-foreground">
          {formatCurrency(summary.deliveryFee, currency)}
        </Text>
      </View>
      <View className="flex-row items-center justify-between">
        <Text className="text-sm text-muted">Taxes & Charges</Text>
        <Text className="text-sm font-medium text-foreground">
          {formatCurrency(summary.taxAmount, currency)}
        </Text>
      </View>
      {summary.discountAmount > 0 ? (
        <View className="flex-row items-center justify-between">
          <Text className="text-sm font-medium text-success">Savings & Discount</Text>
          <Text className="text-sm font-bold text-success">
            -{formatCurrency(summary.discountAmount, currency)}
          </Text>
        </View>
      ) : null}
      <View className="my-1 h-px bg-border" />
      <View className="flex-row items-center justify-between">
        <Text className="text-base font-extrabold text-foreground">To Pay</Text>
        <Text className="text-lg font-extrabold text-accent">
          {formatCurrency(summary.totalAmount, currency)}
        </Text>
      </View>
    </View>
  );
}
