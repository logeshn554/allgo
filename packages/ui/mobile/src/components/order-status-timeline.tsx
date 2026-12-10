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
 * Vertical order status timeline with AllGo rounded-3xl card styling and terminal state banner.
 */
export function OrderStatusTimeline({ status, steps }: OrderStatusTimelineProps) {
  if (TERMINAL_STATUSES.has(status)) {
    const isWarning = status === ORDER_STATUSES.REFUNDED;
    return (
      <View
        accessibilityRole="text"
        accessibilityLabel={`Order status: ${getOrderStatusLabel(status)}`}
        className={`rounded-3xl border p-4 shadow-sm ${
          isWarning ? 'border-warning/40 bg-warning/10' : 'border-danger/40 bg-danger/10'
        }`}
      >
        <Text className={`text-sm font-bold ${isWarning ? 'text-warning' : 'text-danger'}`}>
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
    <View className="gap-3 rounded-3xl border border-border bg-surface p-4 shadow-sm">
      <Text className="text-xs font-bold tracking-wider text-muted uppercase">
        Live Order Progress
      </Text>
      {resolvedSteps.map((step, index) => {
        const dotClass = step.current
          ? 'h-3.5 w-3.5 bg-accent border-2 border-accent/30'
          : step.completed
            ? 'h-3 w-3 bg-success'
            : 'h-3 w-3 bg-border';
        const lineClass = step.completed ? 'bg-success/50' : 'bg-border';
        const textClass = step.current
          ? 'font-bold text-accent'
          : step.completed
            ? 'font-medium text-foreground'
            : 'text-muted';

        return (
          <View key={step.status} className="flex-row items-start gap-3">
            <View className="items-center pt-0.5">
              <View className={`rounded-full ${dotClass}`} />
              {index < resolvedSteps.length - 1 ? (
                <View className={`mt-1 h-5 w-0.5 ${lineClass}`} />
              ) : null}
            </View>
            <Text className={`flex-1 text-sm ${textClass}`}>{step.label}</Text>
          </View>
        );
      })}
    </View>
  );
}
