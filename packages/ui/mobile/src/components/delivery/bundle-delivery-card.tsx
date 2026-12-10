import { Text, View } from 'react-native';
import { Button, Card } from 'heroui-native';
import { AppBadge } from '../primitives/app-badge';

export interface BundleStopDisplay {
  id: string;
  stopSequence: number;
  storeName: string;
  orderType: string;
  status: 'pending' | 'arrived' | 'picked_up' | 'completed';
  distanceLabel?: string;
}

export interface BundleDeliveryCardProps {
  title?: string;
  badgeText?: string;
  summaryText?: string;
  stops: BundleStopDisplay[];
  dropoffAddress?: string;
  primaryActionLabel?: string;
  onPrimaryAction?: () => void;
  isSubmitting?: boolean;
}

/**
 * Shared multi-stop bundle card used by Customer (tracking/checkout),
 * Driver (active multi-stop pickup route), and Merchant (bundle order indicator).
 */
export function BundleDeliveryCard({
  title = 'Multi-Stop Bundle Delivery',
  badgeText = '1-DRIVER BUNDLE',
  summaryText,
  stops,
  dropoffAddress,
  primaryActionLabel,
  onPrimaryAction,
  isSubmitting = false,
}: BundleDeliveryCardProps) {
  return (
    <Card className="rounded-3xl border border-border bg-surface p-4">
      <View className="gap-3">
        <View className="flex-row items-center justify-between gap-2">
          <AppBadge label={badgeText} tone="warning" />
          {summaryText ? (
            <Text className="text-xs font-semibold text-muted">{summaryText}</Text>
          ) : null}
        </View>

        <Text className="text-base font-bold text-foreground">{title}</Text>

        <View className="gap-2.5">
          {stops.map((stop) => {
            const isDone = stop.status === 'picked_up' || stop.status === 'completed';
            return (
              <View key={stop.id} className="flex-row items-center gap-3">
                <View
                  className={`h-6 w-6 items-center justify-center rounded-full ${
                    isDone ? 'bg-success' : 'bg-accent'
                  }`}
                >
                  <Text className="text-xs font-bold text-accent-foreground">
                    {stop.stopSequence}
                  </Text>
                </View>
                <View className="flex-1">
                  <Text className="text-sm font-semibold text-foreground">{stop.storeName}</Text>
                  <Text className="text-xs text-muted">
                    {stop.orderType.toUpperCase()}
                    {stop.distanceLabel ? ` • ${stop.distanceLabel}` : ''}
                    {isDone ? ' • Picked Up' : ''}
                  </Text>
                </View>
              </View>
            );
          })}

          {dropoffAddress ? (
            <View className="flex-row items-center gap-3">
              <View className="h-6 w-6 items-center justify-center rounded-full bg-surface-secondary">
                <Text className="text-xs font-bold text-accent">D</Text>
              </View>
              <View className="flex-1">
                <Text className="text-sm font-semibold text-foreground">Dropoff</Text>
                <Text className="text-xs text-muted">{dropoffAddress}</Text>
              </View>
            </View>
          ) : null}
        </View>

        {primaryActionLabel && onPrimaryAction ? (
          <Button isDisabled={isSubmitting} onPress={onPrimaryAction} className="mt-1 rounded-full">
            <Button.Label>{primaryActionLabel}</Button.Label>
          </Button>
        ) : null}
      </View>
    </Card>
  );
}
