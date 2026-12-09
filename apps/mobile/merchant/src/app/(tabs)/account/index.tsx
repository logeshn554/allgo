import { useState } from 'react';
import { ScrollView } from 'react-native';
import { router } from 'expo-router';
import {
  DeviceSessionsList,
  ProfileHeader,
  SettingsList,
  SignOutButton,
  useToast,
} from '@org/ui-mobile';

const INITIAL_SESSIONS = [
  {
    id: 'sess-1',
    sessionId: 'sess-1',
    deviceId: 'dev-1',
    deviceName: 'Pixel 8 Pro',
    deviceType: 'mobile',
    os: 'Android',
    browser: null,
    appId: 'merchant' as const,
    appVersion: '1.0.0',
    ipAddress: null,
    isCurrent: true,
    isTrusted: true,
    lastActiveAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 86400000).toISOString(),
  },
];

export default function MerchantAccountScreen() {
  const { showToast } = useToast();
  const [sessions, setSessions] = useState(INITIAL_SESSIONS);

  return (
    <ScrollView className="flex-1 bg-background" contentContainerClassName="gap-4 p-4">
      <ProfileHeader
        name="Aarav Sharma"
        phone="+91 98765 43210"
        verificationStatus="approved"
      />

      <SettingsList
        title="Merchant Settings"
        items={[
          {
            title: 'Analytics',
            subtitle: 'Revenue and order trends',
            onPress: () => router.push('/analytics'),
          },
          {
            title: 'Inventory',
            subtitle: 'Stock levels and adjustments',
            onPress: () => router.push('/inventory'),
          },
        ]}
      />

      <DeviceSessionsList
        sessions={sessions}
        onRevoke={(id) => {
          setSessions((prev) => prev.filter((s) => s.id !== id));
          showToast({ title: 'Session Revoked', tone: 'info' });
        }}
      />

      <SignOutButton onSignOut={() => router.replace('/(auth)/login')} />
    </ScrollView>
  );
}
