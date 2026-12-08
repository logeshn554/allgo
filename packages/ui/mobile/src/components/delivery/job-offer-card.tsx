import { Text, View } from 'react-native';
import type { DeliveryJobSummary } from '@org/types';
import { formatCurrency } from '@org/utils';
import { Button } from 'heroui-native/button';
import { AppBadge } from '../primitives/app-badge';

export interface JobOfferCardProps {
  job: DeliveryJobSummary;
  secondsRemaining?: number;
  onAccept: (jobId: string) => void;
  onDecline?: (jobId: string) => void;
}

export function JobOfferCard({
  job,
  secondsRemaining,
  onAccept,
  onDecline,
}: JobOfferCardProps) {
  return (
    <View className="border-accent/40 gap-3 rounded-2xl border bg-surface p-4">
      <View className="flex-row items-center justify-between gap-2">
        <Text className="text-base font-bold text-foreground">
          New Delivery • {formatCurrency(job.payoutAmount)}
        </Text>
        {typeof secondsRemaining === 'number' ? (
          <AppBadge label={`${secondsRemaining}s`} tone="warning" />
        ) : null}
      </View>
      <Text className="text-xs text-muted">
        Estimated distance: {job.estimatedDistanceKm.toFixed(1)} km
      </Text>
      <View className="flex-row gap-2">
        {onDecline ? (
          <Button size="sm" variant="tertiary" onPress={() => onDecline(job.id)}>
            Decline
          </Button>
        ) : null}
        <Button size="sm" onPress={() => onAccept(job.id)} className="flex-1">
          Accept Offer
        </Button>
      </View>
    </View>
  );
}
