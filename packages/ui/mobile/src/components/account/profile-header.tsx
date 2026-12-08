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
    <View className="border-divider flex-row items-center gap-3.5 rounded-2xl border bg-surface p-4">
      <Avatar name={name} uri={avatarUri} size="lg" />
      <View className="flex-1 gap-1">
        <Text className="text-base font-semibold text-foreground">{name}</Text>
        {phone ? <Text className="text-xs text-muted">{phone}</Text> : null}
        {verificationStatus ? (
          <StatusBadge kind="verification" status={verificationStatus} />
        ) : null}
      </View>
    </View>
  );
}
