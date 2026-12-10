import { Text, View } from 'react-native';
import type { VerificationStatusBannerProps } from '@org/app-core';
import type { VerificationStatus } from '@org/constants';
import { Button } from 'heroui-native/button';

const STATUS_CONFIG: Record<
  VerificationStatus,
  { title: string; containerClass: string; textClass: string; dotClass: string }
> = {
  pending: {
    title: 'Verification Pending',
    containerClass: 'border-warning/35 bg-warning/10',
    textClass: 'text-warning',
    dotClass: 'bg-warning',
  },
  under_review: {
    title: 'Under Review',
    containerClass: 'border-accent/35 bg-accent/10',
    textClass: 'text-accent',
    dotClass: 'bg-accent',
  },
  approved: {
    title: 'Verified Account',
    containerClass: 'border-success/35 bg-success/10',
    textClass: 'text-success',
    dotClass: 'bg-success',
  },
  rejected: {
    title: 'Verification Rejected',
    containerClass: 'border-danger/35 bg-danger/10',
    textClass: 'text-danger',
    dotClass: 'bg-danger',
  },
  suspended: {
    title: 'Account Suspended',
    containerClass: 'border-danger/35 bg-danger/10',
    textClass: 'text-danger',
    dotClass: 'bg-danger',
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
    <View className={`gap-2.5 rounded-3xl border p-4 shadow-sm ${config.containerClass}`}>
      <View className="flex-row items-center gap-2">
        <View className={`h-2.5 w-2.5 rounded-full ${config.dotClass}`} />
        <Text className={`text-sm font-extrabold ${config.textClass}`}>{config.title}</Text>
      </View>
      {reason ? <Text className="text-xs leading-4 text-foreground">{reason}</Text> : null}
      {onAction && actionLabel ? (
        <View className="pt-1">
          <Button size="sm" variant="secondary" className="rounded-full" onPress={onAction}>
            {actionLabel}
          </Button>
        </View>
      ) : null}
    </View>
  );
}
