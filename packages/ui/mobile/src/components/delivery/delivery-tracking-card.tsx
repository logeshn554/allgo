import { Text, View } from 'react-native';
import { getDeliveryStatusLabel } from '@org/app-core';
import type { DeliveryJobStatus } from '@org/constants';
import type { GeoPoint } from '@org/types';
import { StatusBadge } from '../primitives/status-badge';
import { MapPreview } from '../location/map-preview';

export interface DeliveryTrackingCardProps {
  status: DeliveryJobStatus;
  driverName?: string | null;
  etaMinutes?: number | null;
  driverLocation?: GeoPoint | null;
  dropoffLocation?: GeoPoint | null;
  dropoffLabel?: string;
}

const TRACKING_STEPS: Array<{ key: DeliveryJobStatus; label: string }> = [
  { key: 'accepted', label: 'Assigned' },
  { key: 'arrived_at_merchant', label: 'Pickup' },
  { key: 'picked_up', label: 'Picked Up' },
  { key: 'arrived_at_customer', label: 'Arriving' },
  { key: 'delivered', label: 'Delivered' },
];

function getStepIndex(status: DeliveryJobStatus): number {
  const idx = TRACKING_STEPS.findIndex((s) => s.key === status);
  if (idx >= 0) return idx;
  if (status === 'offered' || status === 'pending_assignment') return 0;
  return -1;
}

export function DeliveryTrackingCard({
  status,
  driverName,
  etaMinutes,
  driverLocation = null,
  dropoffLocation = null,
  dropoffLabel = 'Dropoff',
}: DeliveryTrackingCardProps) {
  const activeIndex = getStepIndex(status);
  const initials = driverName
    ? driverName
        .split(' ')
        .map((part) => part[0])
        .join('')
        .slice(0, 2)
        .toUpperCase()
    : 'P';

  return (
    <View className="border-border gap-3.5 rounded-3xl border bg-surface p-4 shadow-sm">
      <View className="flex-row items-center justify-between gap-2">
        <View className="min-w-0 flex-1">
          <Text className="text-xs font-medium text-muted">Live Delivery Status</Text>
          <Text className="text-base font-semibold text-foreground">
            {getDeliveryStatusLabel(status)}
          </Text>
        </View>
        <StatusBadge kind="delivery" status={status} />
      </View>

      {/* 5-step progress indicator */}
      {activeIndex >= 0 ? (
        <View className="gap-1.5">
          <View className="flex-row items-center gap-1">
            {TRACKING_STEPS.map((step, index) => (
              <View
                key={step.key}
                className={`h-1.5 flex-1 rounded-full ${
                  index <= activeIndex ? 'bg-accent' : 'bg-default'
                }`}
              />
            ))}
          </View>
          <View className="flex-row justify-between">
            {TRACKING_STEPS.map((step, index) => (
              <Text
                key={step.key}
                className={`text-[10px] ${
                  index <= activeIndex ? 'font-semibold text-foreground' : 'text-muted'
                }`}
              >
                {step.label}
              </Text>
            ))}
          </View>
        </View>
      ) : null}

      {/* Partner & ETA Row */}
      {driverName || typeof etaMinutes === 'number' ? (
        <View className="border-border flex-row items-center justify-between gap-3 rounded-2xl border bg-background px-3 py-2.5">
          {driverName ? (
            <View className="flex-row items-center gap-2.5">
              <View className="h-8 w-8 items-center justify-center rounded-full bg-accent/15">
                <Text className="text-xs font-bold text-accent">{initials}</Text>
              </View>
              <View>
                <Text className="text-[11px] text-muted">Delivery Partner</Text>
                <Text className="text-sm font-semibold text-foreground">{driverName}</Text>
              </View>
            </View>
          ) : (
            <View />
          )}

          {typeof etaMinutes === 'number' ? (
            <View className="rounded-full bg-accent/15 px-3 py-1">
              <Text className="text-xs font-semibold text-accent">ETA {etaMinutes} min</Text>
            </View>
          ) : null}
        </View>
      ) : null}

      {/* Optional Embedded Live Map */}
      {driverLocation || dropoffLocation ? (
        <MapPreview
          point={driverLocation ?? dropoffLocation}
          label={driverLocation ? 'Partner Live Location' : dropoffLabel}
          secondaryPoint={driverLocation && dropoffLocation ? dropoffLocation : null}
          secondaryLabel={dropoffLabel}
          etaMinutes={etaMinutes}
          compact
        />
      ) : null}
    </View>
  );
}
