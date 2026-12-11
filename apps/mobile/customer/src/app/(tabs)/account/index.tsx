import { useEffect, useState } from 'react';
import { Alert, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Button, Card, Input } from 'heroui-native';
import type { DeviceSessionSummary } from '@org/types';
import {
  DeviceSessionsList,
  ProfileHeader,
  SettingsList,
  SignOutButton,
  useToast,
} from '@org/ui-mobile';
import { mobileCustomerApi } from '../../../lib/auth';
import { useSession } from '../../../store/session';

export default function CustomerAccountScreen() {
  const { showToast } = useToast();
  const { identity, refreshIdentity, signOut } = useSession();
  const [sessions, setSessions] = useState<DeviceSessionSummary[]>([]);
  const [editName, setEditName] = useState(identity?.customerProfile?.displayName ?? '');
  const [editEmail, setEditEmail] = useState(identity?.customerProfile?.contactEmail ?? '');
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    if (identity?.customerProfile) {
      setEditName(identity.customerProfile.displayName);
      setEditEmail(identity.customerProfile.contactEmail ?? '');
    }
  }, [identity]);

  useEffect(() => {
    if (!identity) {
      void refreshIdentity();
    }
    void mobileCustomerApi
      .request<DeviceSessionSummary[]>('/devices/sessions')
      .then(setSessions)
      .catch(() => {
        // ignore transient session list fetch errors
      });
  }, [identity, refreshIdentity]);

  const displayName = identity?.customerProfile?.displayName || identity?.name || 'Customer';
  const phone = identity?.phoneNumber || '';

  return (
    <ScrollView className="flex-1 bg-background" contentContainerClassName="gap-5 p-4 pb-8">
      <ProfileHeader
        name={displayName}
        phone={phone}
        verificationStatus={identity?.phoneNumberVerified ? 'approved' : 'pending'}
      />

      <Card className="rounded-3xl border border-border bg-surface p-4">
        <View className="gap-3">
          <Text className="text-sm font-semibold text-foreground">Edit Profile</Text>
          <Input value={editName} onChangeText={setEditName} placeholder="Full name" />
          <Input
            value={editEmail}
            onChangeText={setEditEmail}
            placeholder="Contact email (optional)"
            keyboardType="email-address"
            autoCapitalize="none"
          />
          <Button
            size="sm"
            isDisabled={savingProfile || editName.trim().length < 2}
            onPress={async () => {
              setSavingProfile(true);
              try {
                await mobileCustomerApi.request('/customers/profile', {
                  method: 'PATCH',
                  body: JSON.stringify({
                    displayName: editName.trim(),
                    contactEmail: editEmail.trim(),
                  }),
                });
                await refreshIdentity();
                showToast({ title: 'Profile updated', tone: 'success' });
              } catch (err) {
                showToast({
                  title: 'Update failed',
                  description: err instanceof Error ? err.message : 'Unable to update profile',
                  tone: 'danger',
                });
              } finally {
                setSavingProfile(false);
              }
            }}
          >
            <Button.Label>{savingProfile ? 'Saving...' : 'Save Profile'}</Button.Label>
          </Button>
        </View>
      </Card>

      <SettingsList
        title="Account & Preferences"
        items={[
          {
            title: 'My Orders',
            subtitle: 'Track active and past deliveries',
            onPress: () => router.push('/(tabs)/explore'),
          },
          {
            title: 'Saved Addresses',
            subtitle: 'Manage delivery locations',
            onPress: () => router.push('/addresses'),
          },
          {
            title: 'My Rides & Handoffs',
            subtitle: 'Book rides or view trip history',
            onPress: () => router.push('/rides'),
          },
          {
            title: 'Notifications',
            subtitle: 'Live order and ride updates',
            onPress: () => router.push('/notifications'),
          },
          {
            title: 'Shopping Cart',
            subtitle: 'Review items ready for checkout',
            onPress: () => router.push('/(tabs)/cart'),
          },
          {
            title: 'Switch Account',
            subtitle: 'Sign in with another phone number',
            onPress: async () => {
              await signOut();
              router.replace('/(auth)/login');
            },
          },
        ]}
      />

      <View className="gap-2.5">
        <Text className="text-xs font-semibold tracking-wide text-muted uppercase">
          Active Sessions
        </Text>
        <DeviceSessionsList
          sessions={sessions}
          onRevoke={async (sessionId) => {
            try {
              await mobileCustomerApi.request(`/devices/sessions/${sessionId}`, {
                method: 'DELETE',
              });
              setSessions((prev) => prev.filter((s) => (s.sessionId || s.id) !== sessionId));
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
      </View>

      <SignOutButton
        onSignOut={async () => {
          await signOut();
          showToast({ title: 'Signed Out', tone: 'info' });
          router.replace('/(auth)/login');
        }}
      />

      <Button
        variant="danger"
        onPress={() => {
          Alert.alert(
            'Delete Account',
            'This will deactivate your customer profile and sign you out. Historical order records remain archived.',
            [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'Delete Account',
                style: 'destructive',
                onPress: () => {
                  void mobileCustomerApi
                    .request('/customers/account', { method: 'DELETE' })
                    .then(async () => {
                      await signOut();
                      showToast({ title: 'Account deleted', tone: 'info' });
                      router.replace('/(auth)/login');
                    })
                    .catch((err) => {
                      showToast({
                        title: 'Delete failed',
                        description:
                          err instanceof Error ? err.message : 'Unable to delete account',
                        tone: 'danger',
                      });
                    });
                },
              },
            ],
          );
        }}
      >
        <Button.Label>Delete Account</Button.Label>
      </Button>
    </ScrollView>
  );
}
