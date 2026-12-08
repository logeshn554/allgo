import { Text, View } from 'react-native';
import { getOrderTimelineSteps, type OrderStatusTimelineProps } from '@org/app-core';

/**
 * Vertical order status timeline driven by @org/app-core view-model steps.
 */
export function OrderStatusTimeline({ status, steps }: OrderStatusTimelineProps) {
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
