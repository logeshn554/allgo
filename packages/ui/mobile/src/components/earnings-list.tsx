import { Text, View } from 'react-native';
import type { EarningsListProps } from '@org/app-core';
import { formatCurrency } from '@org/utils';
import { AppEmptyState } from './app-empty-state';

/**
 * Partner earnings summary and ledger list styled in AllGo rounded-3xl cards.
 */
export function EarningsList({ items, totalEarnings, currency }: EarningsListProps) {
  return (
    <View className="gap-3.5">
      <View className="rounded-3xl border border-accent/20 bg-surface p-5 shadow-sm">
        <Text className="text-xs font-bold tracking-wider text-muted uppercase">
          Total Earnings
        </Text>
        <Text className="mt-1 text-3xl font-extrabold text-foreground">
          {formatCurrency(totalEarnings, currency)}
        </Text>
      </View>

      {items.length === 0 ? (
        <AppEmptyState
          title="No earnings yet"
          description="Completed deliveries and rides will appear here."
        />
      ) : (
        <View className="gap-2.5">
          {items.map((item) => (
            <View
              key={item.id}
              className="flex-row items-center justify-between rounded-3xl border border-border bg-surface p-4 shadow-sm"
            >
              <View className="flex-1 gap-0.5">
                <Text className="text-sm font-bold text-foreground capitalize">
                  {item.sourceType}
                </Text>
                <Text className="text-xs text-muted">{item.createdAt}</Text>
              </View>
              <View className="rounded-full bg-success/15 px-3 py-1">
                <Text className="text-sm font-extrabold text-success">
                  +{formatCurrency(item.netAmount, currency)}
                </Text>
              </View>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}
