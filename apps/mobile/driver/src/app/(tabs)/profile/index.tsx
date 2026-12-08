import { useState, type ComponentProps } from 'react';
import { ScrollView } from 'react-native';
import { router } from 'expo-router';
import {
  DeviceSessionsList,
  ProfileHeader,
  SettingsList,
  SignOutButton,
  useToast,
} from '@org/ui-mobile';

type SessionItem = ComponentProps<typeof DeviceSessionsList>['sessions'][number];

const INITIAL_SESSIONS: SessionItem[] = [
  {
    id: 'sess-current',
    sessionId: 'sess-current',
    deviceId: 'dev-1',
    deviceName: 'Pixel 8 Pro',
    deviceType: 'android',
    os: 'Android 15',
    browser: null,
    appId: 'driver',
    appVersion: '1.0.0',
    ipAddress: '127.0.0.1',
    lastActiveAt: 'Active now',
    isCurrent: true,
    isTrusted: true,
    expiresAt: '2026-12-31T23:59:59Z',
  },
];

export default function DriverProfileScreen() {
  const [sessions, setSessions] = useState<SessionItem[]>(INITIAL_SESSIONS);
  const { showToast } = useToast();

  return (
    <ScrollView className="flex-1 bg-background" contentContainerClassName="gap-4 p-4">
      <ProfileHeader
        name="Aarav Kumar"
        phone="+91 98765 43210"
        verificationStatus="approved"
      />

      <SettingsList
        title="Driver Settings"
        items={[
          {
            title: 'Vehicle & Documents',
            subtitle: 'Update license, RC, and vehicle info',
            onPress: () => router.push('/(auth)/register'),
          },
          {
            title: 'Payouts & Earnings',
            subtitle: 'View daily payouts and trip ledger',
            onPress: () => router.push('/(tabs)/earnings'),
          },
        ]}
      />

      <DeviceSessionsList
        sessions={sessions}
        onRevoke={(sessionId) => {
          setSessions((prev) => prev.filter((s) => s.id !== sessionId));
          showToast({ title: 'Session revoked', tone: 'info' });
        }}
        onRevokeOthers={() => {
          setSessions((prev) => prev.filter((s) => s.isCurrent));
          showToast({ title: 'Other sessions revoked', tone: 'info' });
        }}
      />

      <SignOutButton
        onSignOut={() => {
          showToast({ title: 'Signed out', tone: 'info' });
          router.replace('/(auth)/login');
        }}
      />
    </ScrollView>
  );
}
