import { Text, View } from 'react-native';
import type { DeviceSessionSummary } from '@org/types';
import { Button } from 'heroui-native/button';
import { AppEmptyState } from '../app-empty-state';
import { AppBadge } from '../primitives/app-badge';

export interface DeviceSessionsListProps {
  sessions: DeviceSessionSummary[];
  onRevoke: (sessionId: string) => void;
  onRevokeOthers?: () => void;
}

export function DeviceSessionsList({
  sessions,
  onRevoke,
  onRevokeOthers,
}: DeviceSessionsListProps) {
  if (sessions.length === 0) {
    return (
      <AppEmptyState
        title="No active sessions"
        description="Your active device sessions will appear here."
      />
    );
  }

  return (
    <View className="gap-3">
      {onRevokeOthers && sessions.length > 1 ? (
        <Button size="sm" variant="secondary" onPress={onRevokeOthers}>
          Revoke Other Sessions
        </Button>
      ) : null}
      {sessions.map((s) => (
        <View
          key={s.sessionId || s.id}
          className="border-border flex-row items-center justify-between gap-3 rounded-3xl border bg-surface shadow-sm p-3.5"
        >
          <View className="flex-1 gap-1">
            <View className="flex-row items-center gap-2">
              <Text className="text-sm font-semibold text-foreground">{s.deviceName}</Text>
              {s.isCurrent ? <AppBadge label="Current" tone="success" /> : null}
            </View>
            <Text className="text-xs text-muted">
              {s.deviceType} • {s.ipAddress ?? 'Unknown IP'}
            </Text>
          </View>
          {!s.isCurrent ? (
            <Button size="sm" variant="danger" onPress={() => onRevoke(s.sessionId)}>
              Revoke
            </Button>
          ) : null}
        </View>
      ))}
    </View>
  );
}
