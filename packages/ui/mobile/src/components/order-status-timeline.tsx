import { Text, View } from 'react-native';
import {
  getOrderStatusLabel,
  getOrderTimelineSteps,
  type OrderStatusTimelineProps,
} from '@org/app-core';
import { ORDER_STATUSES } from '@org/constants';

const TERMINAL_STATUSES = new Set<string>([
  ORDER_STATUSES.CANCELLED,
  ORDER_STATUSES.FAILED_DELIVERY,
  ORDER_STATUSES.REFUNDED,
]);

/**
 * Vertical order status timeline with terminal state banner for cancelled/failed/refunded orders.
 */
export function OrderStatusTimeline({ status, steps }: OrderStatusTimelineProps) {
  if (TERMINAL_STATUSES.has(status)) {
    const isWarning = status === ORDER_STATUSES.REFUNDED;
    return (
      <View
        accessibilityRole="text"
        accessibilityLabel={`Order status: ${getOrderStatusLabel(status)}`}
        className={`rounded-xl border p-4 ${
          isWarning ? 'border-warning/40 bg-warning/10' : 'border-danger/40 bg-danger/10'
        }`}
      >
        <Text className={`text-sm font-semibold ${isWarning ? 'text-warning' : 'text-danger'}`}>
          {getOrderStatusLabel(status)}
        </Text>
        <Text className="mt-1 text-xs text-muted">
          {status === ORDER_STATUSES.CANCELLED
            ? 'This order was cancelled.'
            : status === ORDER_STATUSES.FAILED_DELIVERY
              ? 'Delivery could not be completed.'
              : 'Payment for this order has been refunded.'}
        </Text>
      </View>
    );
  }

  const resolvedSteps = steps ?? getOrderTimelineSteps(status);

  return (
    <View className="border-divider gap-3 rounded-xl border bg-surface p-4">
      {resolvedSteps.map((step, index) => {
        const dotClass = step.current ? 'bg-accent' : step.completed ? 'bg-success' : 'bg-divider';
        const textClass = step.current
          ? 'font-semibold text-foreground'
          : step.completed
            ? 'text-foreground'
            : 'text-muted';

        return (
          <View key={step.status} className="flex-row items-center gap-3">
            <View className="items-center">
              <View className={`h-3 w-3 rounded-full ${dotClass}`} />
              {index < resolvedSteps.length - 1 ? (
                <View className="bg-divider mt-1 h-4 w-0.5" />
              ) : null}
            </View>
            <Text className={`text-sm ${textClass}`}>{step.label}</Text>
          </View>
        );
      })}
    </View>
  );
}
