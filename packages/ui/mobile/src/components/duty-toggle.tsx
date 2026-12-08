import { Text, View } from 'react-native';
import type { DutyToggleProps } from '@org/app-core';
import { Button } from 'heroui-native/button';

/**
 * Partner online/offline duty toggle card.
 */
export function DutyToggle({
  isOnline,
  activeCapability,
  onToggle,
  isLoading = false,
}: DutyToggleProps) {
  return (
    <View className="border-divider flex-row items-center justify-between gap-3 rounded-2xl border bg-surface p-4">
      <View className="flex-1 gap-0.5">
        <Text className="text-base font-semibold text-foreground">
          {isOnline ? 'Online' : 'Offline'}
        </Text>
        <Text className="text-xs text-muted">
          {activeCapability ? `Active mode: ${activeCapability}` : 'Ready to accept requests'}
        </Text>
      </View>

      <Button
        size="sm"
        variant={isOnline ? 'secondary' : 'primary'}
        isDisabled={isLoading}
        onPress={() => onToggle(!isOnline)}
      >
        {isLoading ? 'Updating...' : isOnline ? 'Go Offline' : 'Go Online'}
      </Button>
    </View>
  );
}
