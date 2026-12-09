import { useEffect, useState } from 'react';
import { ScrollView } from 'react-native';
import { router } from 'expo-router';
import type { DeviceSessionSummary } from '@org/types';
import {
  DeviceSessionsList,
  ProfileHeader,
  SettingsList,
  SignOutButton,
  useToast,
} from '@org/ui-mobile';
import { mobileDriverApi } from '../../../lib/auth';
import { useSession } from '../../../store/session';

export default function DriverProfileScreen() {
  const [sessions, setSessions] = useState<DeviceSessionSummary[]>([]);
  const { showToast } = useToast();
  const { identity, refreshIdentity, signOut } = useSession();

  useEffect(() => {
    if (!identity) {
      void refreshIdentity();
    }
    void mobileDriverApi
      .request<DeviceSessionSummary[]>('/devices/sessions')
      .then(setSessions)
      .catch(() => {
        // ignore transient session list fetch errors
      });
  }, [identity, refreshIdentity]);

  const displayName =
    identity?.mobilityPartner?.fullName || identity?.name || 'Driver';
  const phone = identity?.phoneNumber || '';
  const verificationStatus =
    identity?.mobilityPartner?.verificationStatus ?? 'pending';

  return (
    <ScrollView className="flex-1 bg-background" contentContainerClassName="gap-4 p-4">
      <ProfileHeader
        name={displayName}
        phone={phone}
        verificationStatus={verificationStatus}
      />

      <SettingsList
        title="Driver Settings"
        items={[
          {
            title: 'Payouts & Earnings',
            subtitle: 'View daily payouts and trip ledger',
            onPress: () => router.push('/(tabs)/earnings'),
          },
        ]}
      />

      <DeviceSessionsList
        sessions={sessions}
        onRevoke={async (sessionId) => {
          try {
            await mobileDriverApi.request(`/devices/sessions/${sessionId}`, {
              method: 'DELETE',
            });
            setSessions((prev) => prev.filter((s) => s.id !== sessionId));
            showToast({ title: 'Session revoked', tone: 'info' });
          } catch (err) {
            showToast({
              title: 'Revoke Failed',
              description: err instanceof Error ? err.message : 'Unable to revoke session',
              tone: 'danger',
            });
          }
        }}
        onRevokeOthers={async () => {
          const others = sessions.filter((s) => !s.isCurrent);
          await Promise.allSettled(
            others.map((s) =>
              mobileDriverApi.request(`/devices/sessions/${s.id}`, {
                method: 'DELETE',
              }),
            ),
          );
          setSessions((prev) => prev.filter((s) => s.isCurrent));
          showToast({ title: 'Other sessions revoked', tone: 'info' });
        }}
      />

      <SignOutButton
        onSignOut={async () => {
          await signOut();
          showToast({ title: 'Signed out', tone: 'info' });
          router.replace('/(auth)/login');
        }}
      />
    </ScrollView>
  );
}
