import { View } from 'react-native';
import { Button } from 'heroui-native/button';

export interface DeliveryActionBarProps {
  primaryLabel: string;
  onPrimary: () => void;
  onReportIssue?: () => void;
  isSubmitting?: boolean;
}

export function DeliveryActionBar({
  primaryLabel,
  onPrimary,
  onReportIssue,
  isSubmitting = false,
}: DeliveryActionBarProps) {
  return (
    <View className="flex-row gap-2">
      {onReportIssue ? (
        <Button variant="danger" size="sm" isDisabled={isSubmitting} onPress={onReportIssue}>
          Issue
        </Button>
      ) : null}
      <Button size="sm" isDisabled={isSubmitting} onPress={onPrimary} className="flex-1">
        {primaryLabel}
      </Button>
    </View>
  );
}
