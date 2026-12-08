import { Text, View } from 'react-native';
import type { EarningsListProps } from '@org/app-core';
import { formatCurrency } from '@org/utils';
import { AppEmptyState } from './app-empty-state';

/**
 * Partner earnings summary and ledger list.
 */
export function EarningsList({ items, totalEarnings, currency }: EarningsListProps) {
  return (
    <View className="gap-3">
      <View className="border-divider rounded-2xl border bg-surface p-4">
        <Text className="text-xs tracking-wide text-muted uppercase">Total Earnings</Text>
        <Text className="mt-1 text-2xl font-bold text-foreground">
          {formatCurrency(totalEarnings, currency)}
        </Text>
      </View>

      {items.length === 0 ? (
        <AppEmptyState
          title="No earnings yet"
          description="Completed deliveries and rides will appear here."
        />
      ) : (
        <View className="gap-2">
          {items.map((item) => (
            <View
              key={item.id}
              className="border-divider flex-row items-center justify-between rounded-xl border bg-surface p-3.5"
            >
              <View className="flex-1 gap-0.5">
                <Text className="text-sm font-medium text-foreground capitalize">
                  {item.sourceType}
                </Text>
                <Text className="text-xs text-muted">{item.createdAt}</Text>
              </View>
              <Text className="text-sm font-semibold text-success">
                {formatCurrency(item.netAmount, currency)}
              </Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}
