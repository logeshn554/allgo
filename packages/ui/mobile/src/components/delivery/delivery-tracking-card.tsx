import { Text, View } from 'react-native';
import { getDeliveryStatusLabel } from '@org/app-core';
import type { DeliveryJobStatus } from '@org/constants';
import { StatusBadge } from '../primitives/status-badge';

export interface DeliveryTrackingCardProps {
  status: DeliveryJobStatus;
  driverName?: string | null;
  etaMinutes?: number | null;
}

export function DeliveryTrackingCard({
  status,
  driverName,
  etaMinutes,
}: DeliveryTrackingCardProps) {
  return (
    <View className="border-border gap-2 rounded-3xl border bg-surface shadow-sm p-4">
      <View className="flex-row items-center justify-between gap-2">
        <Text className="text-sm font-semibold text-foreground">
          {getDeliveryStatusLabel(status)}
        </Text>
        <StatusBadge kind="delivery" status={status} />
      </View>
      {driverName ? <Text className="text-xs text-muted">Partner: {driverName}</Text> : null}
      {typeof etaMinutes === 'number' ? (
        <Text className="text-xs text-accent">ETA: {etaMinutes} min</Text>
      ) : null}
    </View>
  );
}
