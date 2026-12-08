import { Text, View } from 'react-native';
import { getDeliveryStatusLabel, type DeliveryJobCardProps } from '@org/app-core';
import { formatCurrency } from '@org/utils';
import { Button } from 'heroui-native/button';

/**
 * Delivery partner job card with caller-supplied actions.
 */
export function DeliveryJobCard({ job, actions = [] }: DeliveryJobCardProps) {
  return (
    <View className="border-divider gap-3 rounded-2xl border bg-surface p-4">
      <View className="flex-row items-start justify-between gap-3">
        <View className="flex-1 gap-1">
          <Text className="text-sm font-semibold text-foreground">
            Delivery #{job.id.slice(0, 8)}
          </Text>
          <Text className="text-xs text-muted">{getDeliveryStatusLabel(job.status)}</Text>
        </View>
        <Text className="text-sm font-semibold text-foreground">
          {formatCurrency(job.payoutAmount)}
        </Text>
      </View>

      {actions.length > 0 ? (
        <View className="flex-row flex-wrap gap-2">
          {actions.map((action) => (
            <Button
              key={action.label}
              size="sm"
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
