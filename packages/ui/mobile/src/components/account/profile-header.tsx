import { Text, View } from 'react-native';
import type { VerificationStatus } from '@org/constants';
import { Avatar } from '../primitives/avatar';
import { StatusBadge } from '../primitives/status-badge';

export interface ProfileHeaderProps {
  name: string;
  phone?: string | null;
  avatarUri?: string | null;
  verificationStatus?: VerificationStatus;
}

export function ProfileHeader({
  name,
  phone,
  avatarUri,
  verificationStatus,
}: ProfileHeaderProps) {
  return (
    <View className="flex-row items-center gap-4 rounded-3xl border border-border bg-surface p-5 shadow-sm">
      <View className="rounded-full border-2 border-accent/25 p-0.5">
        <Avatar name={name} uri={avatarUri} size="lg" />
      </View>
      <View className="flex-1 gap-1">
        <Text className="text-lg font-extrabold text-foreground" numberOfLines={1}>
          {name}
        </Text>
        {phone ? <Text className="text-xs font-medium text-muted">{phone}</Text> : null}
        {verificationStatus ? (
          <View className="mt-1 self-start">
            <StatusBadge kind="verification" status={verificationStatus} />
          </View>
        ) : null}
      </View>
    </View>
  );
}
