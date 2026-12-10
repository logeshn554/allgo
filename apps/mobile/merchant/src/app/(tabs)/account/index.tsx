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
import { mobileMerchantApi } from '../../../lib/auth';
import { useSession } from '../../../store/session';

export default function MerchantAccountScreen() {
  const { showToast } = useToast();
  const { identity, refreshIdentity, signOut } = useSession();
  const [sessions, setSessions] = useState<DeviceSessionSummary[]>([]);

  useEffect(() => {
    if (!identity) {
      void refreshIdentity();
    }
    void mobileMerchantApi
      .request<DeviceSessionSummary[]>('/devices/sessions')
      .then(setSessions)
      .catch(() => {
        // ignore transient session list fetch errors
      });
  }, [identity, refreshIdentity]);

  const primaryMerchant = identity?.merchantMemberships[0];
  const displayName =
    (primaryMerchant as { businessName?: string; merchantName?: string } | undefined)?.businessName || identity?.name || 'Merchant';
  const phone = identity?.phoneNumber || '';
  const verificationStatus = primaryMerchant?.verificationStatus ?? 'pending';

  return (
    <ScrollView className="flex-1 bg-background" contentContainerClassName="gap-4 p-4">
      <ProfileHeader
        name={displayName}
        phone={phone}
        verificationStatus={verificationStatus}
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
        onRevoke={async (sessionId) => {
          try {
            await mobileMerchantApi.request(`/devices/sessions/${sessionId}`, {
              method: 'DELETE',
            });
            setSessions((prev) => prev.filter((s) => s.id !== sessionId));
            showToast({ title: 'Session Revoked', tone: 'info' });
          } catch (err) {
            showToast({
              title: 'Revoke Failed',
              description: err instanceof Error ? err.message : 'Unable to revoke session',
              tone: 'danger',
            });
          }
        }}
      />

      <SignOutButton
        onSignOut={async () => {
          await signOut();
          showToast({ title: 'Signed Out', tone: 'info' });
          router.replace('/(auth)/login');
        }}
      />
    </ScrollView>
  );
}
