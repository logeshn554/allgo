import { Text, View } from 'react-native';
import type { VerificationStatusBannerProps } from '@org/app-core';
import type { VerificationStatus } from '@org/constants';
import { Button } from 'heroui-native/button';

const STATUS_CONFIG: Record<
  VerificationStatus,
  { title: string; containerClass: string; textClass: string }
> = {
  pending: {
    title: 'Verification Pending',
    containerClass: 'border-warning/40 bg-warning/10',
    textClass: 'text-warning',
  },
  under_review: {
    title: 'Under Review',
    containerClass: 'border-accent/40 bg-accent/10',
    textClass: 'text-accent',
  },
  approved: {
    title: 'Verified',
    containerClass: 'border-success/40 bg-success/10',
    textClass: 'text-success',
  },
  rejected: {
    title: 'Verification Rejected',
    containerClass: 'border-danger/40 bg-danger/10',
    textClass: 'text-danger',
  },
  suspended: {
    title: 'Account Suspended',
    containerClass: 'border-danger/40 bg-danger/10',
    textClass: 'text-danger',
  },
};

/**
 * Status banner for merchant and partner KYC/KYB verification.
 */
export function VerificationStatusBanner({
  status,
  reason,
  onAction,
  actionLabel,
}: VerificationStatusBannerProps) {
  const config = STATUS_CONFIG[status];

  return (
    <View className={`gap-2 rounded-2xl border p-4 ${config.containerClass}`}>
      <Text className={`text-sm font-semibold ${config.textClass}`}>{config.title}</Text>
      {reason ? <Text className="text-xs text-foreground">{reason}</Text> : null}
      {onAction && actionLabel ? (
        <View className="pt-1">
          <Button size="sm" variant="secondary" onPress={onAction}>
            {actionLabel}
          </Button>
        </View>
      ) : null}
    </View>
  );
}
