import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import type { DeviceSessionSummary } from '@org/types';
import {
  DeviceSessionsList,
  ProfileHeader,
  SettingsList,
  SignOutButton,
  useToast,
} from '@org/ui-mobile';

const INITIAL_SESSIONS: DeviceSessionSummary[] = [];

export default function CustomerAccountScreen() {
  const { showToast } = useToast();
  const [sessions, setSessions] = useState<DeviceSessionSummary[]>(INITIAL_SESSIONS);

  return (
    <ScrollView className="flex-1 bg-background" contentContainerClassName="gap-5 p-4 pb-8">
      <ProfileHeader
        name="Aarav Sharma"
        phone="+91 98765 43210"
        verificationStatus="approved"
      />

      <SettingsList
        title="Account & Preferences"
        items={[
          {
            title: 'My Orders',
            subtitle: 'Track active and past deliveries',
            onPress: () => router.push('/(tabs)/explore'),
          },
          {
            title: 'Shopping Cart',
            subtitle: 'Review items ready for checkout',
            onPress: () => router.push('/(tabs)/cart'),
          },
          {
            title: 'Switch Account',
            subtitle: 'Sign in with another phone number',
            onPress: () => router.push('/(auth)/login'),
          },
        ]}
      />

      <View className="gap-2.5">
        <Text className="text-xs font-semibold tracking-wide text-muted uppercase">
          Active Sessions
        </Text>
        <DeviceSessionsList
          sessions={sessions}
          onRevoke={(id) => {
            setSessions((prev) => prev.filter((s) => s.id !== id));
            showToast({ title: 'Session Revoked', tone: 'info' });
          }}
        />
      </View>

      <SignOutButton
        onSignOut={() => {
          showToast({ title: 'Signed Out', tone: 'info' });
          router.replace('/(auth)/login');
        }}
      />
    </ScrollView>
  );
}
