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
    <View className="gap-3.5 rounded-3xl border border-accent/35 bg-surface p-4 shadow-sm">
      <View className="flex-row items-center justify-between gap-2">
        <View className="gap-0.5">
          <Text className="text-[11px] font-bold tracking-wider text-accent uppercase">
            Incoming Delivery Offer
          </Text>
          <Text className="text-xl font-extrabold text-foreground">
            {formatCurrency(job.payoutAmount)}
          </Text>
        </View>
        {typeof secondsRemaining === 'number' ? (
          <AppBadge label={`${secondsRemaining}s left`} tone="warning" />
        ) : null}
      </View>

      <View className="flex-row items-center gap-2 rounded-2xl bg-background px-3 py-2">
        <View className="h-2 w-2 rounded-full bg-accent" />
        <Text className="text-xs font-medium text-muted">
          Estimated distance: {job.estimatedDistanceKm.toFixed(1)} km
        </Text>
      </View>

      <View className="flex-row gap-2.5">
        {onDecline ? (
          <Button
            size="sm"
            variant="tertiary"
            className="rounded-full px-4"
            onPress={() => onDecline(job.id)}
          >
            Decline
          </Button>
        ) : null}
        <Button
          size="sm"
          className="flex-1 rounded-full"
          onPress={() => onAccept(job.id)}
        >
          Accept Offer →
        </Button>
      </View>
    </View>
  );
}
