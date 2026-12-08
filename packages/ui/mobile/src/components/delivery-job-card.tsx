import { Text, View } from 'react-native';
import {
  DELIVERY_JOB_STATUSES,
  getDeliveryStatusLabel,
  type DeliveryJobCardProps,
} from '@org/app-core';
import type { DeliveryJobStatus } from '@org/constants';
import { formatCurrency } from '@org/utils';
import { Button } from 'heroui-native/button';

const NEXT_STATUS_MAP: Partial<Record<DeliveryJobStatus, DeliveryJobStatus>> = {
  [DELIVERY_JOB_STATUSES.ACCEPTED]: DELIVERY_JOB_STATUSES.ARRIVED_AT_MERCHANT,
  [DELIVERY_JOB_STATUSES.ARRIVED_AT_MERCHANT]: DELIVERY_JOB_STATUSES.PICKED_UP,
  [DELIVERY_JOB_STATUSES.PICKED_UP]: DELIVERY_JOB_STATUSES.ARRIVED_AT_CUSTOMER,
  [DELIVERY_JOB_STATUSES.ARRIVED_AT_CUSTOMER]: DELIVERY_JOB_STATUSES.DELIVERED,
};

/**
 * Delivery partner job card with accept and status-advancement actions.
 */
export function DeliveryJobCard({ job, onAccept, onAdvanceStatus }: DeliveryJobCardProps) {
  const nextStatus = NEXT_STATUS_MAP[job.status];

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

      <View className="flex-row gap-2">
        {job.status === DELIVERY_JOB_STATUSES.OFFERED && onAccept ? (
          <Button size="sm" onPress={() => onAccept(job.id)}>
            Accept Job
          </Button>
        ) : null}
        {nextStatus && onAdvanceStatus ? (
          <Button size="sm" variant="secondary" onPress={() => onAdvanceStatus(job.id, nextStatus)}>
            Mark {getDeliveryStatusLabel(nextStatus)}
          </Button>
        ) : null}
      </View>
    </View>
  );
}
