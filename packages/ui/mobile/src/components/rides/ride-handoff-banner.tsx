import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { Button, Card } from 'heroui-native';
import { AppBadge } from '../primitives/app-badge';

export interface RideHandoffBannerProps {
  mode: 'customer' | 'driver';
  expiresAt: string;
  partnerName?: string;
  dropoffLabel?: string;
  estimatedFare?: string | number;
  isSubmitting?: boolean;
  onPrimaryAction: () => void;
  onDecline?: () => void;
}

function formatRemaining(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Shared 3-minute post-delivery ride handoff banner.
 * - mode="customer": prompts customer to book a ride with the delivery partner who just arrived.
 * - mode="driver": alerts driver to accept/decline the customer's handoff ride offer within 180s.
 */
export function RideHandoffBanner({
  mode,
  expiresAt,
  partnerName,
  dropoffLabel,
  estimatedFare,
  isSubmitting = false,
  onPrimaryAction,
  onDecline,
}: RideHandoffBannerProps) {
  const [remainingSec, setRemainingSec] = useState(() =>
    Math.max(0, Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000)),
  );

  useEffect(() => {
    const update = () => {
      setRemainingSec(
        Math.max(0, Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000)),
      );
    };
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [expiresAt]);

  if (remainingSec <= 0) {
    return null;
  }

  const isDriver = mode === 'driver';

  return (
    <Card className="rounded-3xl border-2 border-accent bg-surface p-4">
      <View className="gap-3">
        <View className="flex-row items-center justify-between gap-2">
          <AppBadge
            label={isDriver ? '3-MIN RIDE HANDOFF OFFER' : 'SAME-PARTNER RIDE READY'}
            tone="warning"
          />
          <View
            className="rounded-full px-3 py-1"
            style={{ backgroundColor: '#FFF1E8' }}
          >
            <Text className="text-xs font-extrabold" style={{ color: '#EA580C' }}>
              {formatRemaining(remainingSec)}
            </Text>
          </View>
        </View>

        <View className="gap-1">
          <Text className="text-base font-bold text-foreground">
            {isDriver
              ? `Instant Ride Handoff${estimatedFare != null ? ` • ₹${estimatedFare}` : ''}`
              : `${partnerName ? `Partner ${partnerName}` : 'Your delivery partner'} is right outside`}
          </Text>
          <Text className="text-xs text-muted">
            {isDriver
              ? dropoffLabel
                ? `Dropoff: ${dropoffLabel} — Accept before timer expires to start immediately.`
                : 'Accept within 3 minutes to pick up the customer you just delivered to.'
              : 'Need a ride right now? Book directly with the same partner before the 3-minute window closes.'}
          </Text>
        </View>

        <View className="flex-row gap-2">
          {isDriver && onDecline ? (
            <Button
              variant="secondary"
              isDisabled={isSubmitting}
              onPress={onDecline}
              className="flex-1 rounded-full"
            >
              <Button.Label>Decline</Button.Label>
            </Button>
          ) : null}
          <Button
            isDisabled={isSubmitting}
            onPress={onPrimaryAction}
            className="flex-1 rounded-full"
          >
            <Button.Label>
              {isSubmitting
                ? 'Please wait...'
                : isDriver
                  ? 'Accept Ride'
                  : 'Book Ride with Same Partner'}
            </Button.Label>
          </Button>
        </View>
      </View>
    </Card>
  );
}
