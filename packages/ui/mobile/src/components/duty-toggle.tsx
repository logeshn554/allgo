import { Text, View } from 'react-native';
import type { DutyToggleProps } from '@org/app-core';
import { Button } from 'heroui-native/button';

/**
 * Partner online/offline duty toggle card.
 * Styled in AllGo elevated rounded-3xl layout with live emerald/muted status pill.
 */
export function DutyToggle({
  isOnline,
  activeCapability,
  onToggle,
  isLoading = false,
}: DutyToggleProps) {
  return (
    <View
      className={
        isOnline
          ? 'flex-row items-center justify-between gap-3 rounded-3xl border border-success/30 bg-surface p-4 shadow-sm'
          : 'flex-row items-center justify-between gap-3 rounded-3xl border border-border bg-surface p-4 shadow-sm'
      }
    >
      <View className="flex-1 gap-1">
        <View className="flex-row items-center gap-2">
          <View
            className={
              isOnline ? 'h-2.5 w-2.5 rounded-full bg-success' : 'h-2.5 w-2.5 rounded-full bg-muted'
            }
          />
          <Text className="text-base font-extrabold text-foreground">
            {isOnline ? 'Online & Active' : 'Currently Offline'}
          </Text>
        </View>
        <Text className="text-xs text-muted">
          {activeCapability
            ? `Active mode: ${activeCapability}`
            : isOnline
              ? 'Receiving live deliveries & ride offers'
              : 'Go online to start earning'}
        </Text>
      </View>

      <Button
        size="sm"
        variant={isOnline ? 'secondary' : 'primary'}
        className="rounded-full px-4"
        isDisabled={isLoading}
        onPress={() => onToggle(!isOnline)}
      >
        {isLoading ? 'Updating...' : isOnline ? 'Go Offline' : 'Go Online'}
      </Button>
    </View>
  );
}
