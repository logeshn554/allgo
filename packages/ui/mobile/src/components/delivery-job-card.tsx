import { Text, View } from 'react-native';
import { getDeliveryStatusLabel, type DeliveryJobCardProps } from '@org/app-core';
import { formatCurrency } from '@org/utils';
import { Button } from 'heroui-native/button';

/**
 * Delivery partner job card with AllGo rounded-3xl card styling, status pill,
 * bold payout display, and pill-shaped caller-supplied actions.
 */
export function DeliveryJobCard({ job, actions = [] }: DeliveryJobCardProps) {
  return (
    <View className="gap-3.5 rounded-3xl border border-border bg-surface p-4 shadow-sm">
      <View className="flex-row items-start justify-between gap-3">
        <View className="flex-1 gap-1.5">
          <View className="flex-row flex-wrap items-center gap-2">
            <Text className="text-sm font-bold text-foreground">
              Delivery #{job.id.slice(0, 8).toUpperCase()}
            </Text>
            <View className="rounded-full bg-accent/15 px-2.5 py-0.5">
              <Text className="text-[11px] font-semibold text-accent">
                {getDeliveryStatusLabel(job.status)}
              </Text>
            </View>
          </View>
        </View>
        <View className="rounded-2xl bg-success/10 px-3 py-1">
          <Text className="text-base font-extrabold text-success">
            {formatCurrency(job.payoutAmount)}
          </Text>
        </View>
      </View>

      {actions.length > 0 ? (
        <View className="flex-row flex-wrap gap-2">
          {actions.map((action) => (
            <Button
              key={action.label}
              size="sm"
              className="rounded-full px-4"
              variant={action.variant === 'danger' ? 'danger' : action.variant ?? 'primary'}
              onPress={action.onPress}
            >
              {action.label}
            </Button>
          ))}
        </View>
      ) : null}
    </View>
  );
}
