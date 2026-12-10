import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, Switch, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Button, Card } from 'heroui-native';
import type { VerificationStatus } from '@org/constants';
import {
  AppEmptyState,
  BrandHeader,
  VerificationStatusBanner,
  useToast,
} from '@org/ui-mobile';
import { mobileMerchantApi } from '../../../lib/auth';
import { useSession } from '../../../store/session';

interface MerchantStoreRecord {
  id: string;
  name: string;
  businessType?: string;
  addressLine1?: string;
  city?: string;
  postalCode?: string;
  isActive?: boolean;
  isOpen?: boolean;
}

interface MerchantAccountRecord {
  id?: string;
  merchantAccountId?: string;
  businessName?: string;
  merchantName?: string;
  verificationStatus?: VerificationStatus;
}

export default function MerchantStoreScreen() {
  const { showToast } = useToast();
  const { identity, refreshIdentity } = useSession();
  const [account, setAccount] = useState<MerchantAccountRecord | null>(null);
  const [stores, setStores] = useState<MerchantStoreRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadStoreProfile = useCallback(async () => {
    try {
      const me = identity ?? (await refreshIdentity());
      const accounts = await mobileMerchantApi
        .request<MerchantAccountRecord[]>('/merchants/mine')
        .catch(() => []);
      const primaryAccount = accounts[0] ?? null;
      setAccount(primaryAccount);

      const merchantId =
        primaryAccount?.merchantAccountId ??
        primaryAccount?.id ??
        (me?.merchantMemberships[0] as { merchantAccountId?: string } | undefined)
          ?.merchantAccountId;

      if (merchantId) {
        const list = await mobileMerchantApi
          .request<MerchantStoreRecord[]>(`/merchants/${merchantId}/stores`)
          .catch(() => []);
        setStores(list);
      } else {
        setStores([]);
      }
    } catch (err) {
      showToast({
        title: 'Store profile unavailable',
        description: err instanceof Error ? err.message : 'Unable to load merchant store details',
        tone: 'danger',
      });
    }
  }, [identity, refreshIdentity, showToast]);

  useEffect(() => {
    setLoading(true);
    void loadStoreProfile().finally(() => setLoading(false));
  }, [loadStoreProfile]);

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator size="large" />
      </View>
    );
  }

  const verificationStatus: VerificationStatus =
    account?.verificationStatus ??
    identity?.merchantMemberships[0]?.verificationStatus ??
    'pending';

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerClassName="gap-4 p-4 pb-8"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={async () => {
            setRefreshing(true);
            await loadStoreProfile();
            setRefreshing(false);
          }}
        />
      }
    >
      <BrandHeader roleLabel="Merchant Partner" subtitle="STORE PROFILE & VERIFICATION" />

      <VerificationStatusBanner
        status={verificationStatus}
        reason={
          verificationStatus === 'approved'
            ? 'Your storefront is verified and accepting live customer orders.'
            : 'Complete onboarding verification to publish your store.'
        }
      />

      {account ? (
        <Card className="rounded-3xl border border-border bg-surface p-4">
          <View className="gap-1">
            <Text className="text-xs font-semibold uppercase tracking-wide text-muted">
              Business Account
            </Text>
            <Text className="text-base font-bold text-foreground">{account.businessName || account.merchantName || 'Merchant Account'}</Text>
          </View>
        </Card>
      ) : null}

      <Text className="text-base font-bold text-foreground">Your Storefronts</Text>
      {stores.length === 0 ? (
        <AppEmptyState
          title="No storefronts registered"
          description="Complete merchant onboarding to add your first store location."
          action={
            <Button className="rounded-full" onPress={() => router.push('/(auth)/register')}>
              <Button.Label>Complete Onboarding</Button.Label>
            </Button>
          }
        />
      ) : (
        stores.map((store) => {
          const isOpen = store.isOpen ?? true;
          return (
            <Card key={store.id} className="rounded-3xl border border-border bg-surface p-4">
              <View className="flex-row items-center justify-between gap-3">
                <View className="flex-1 gap-1.5">
                  <Text className="text-base font-bold text-foreground">{store.name}</Text>
                  {store.businessType ? (
                    <Text className="text-xs font-semibold uppercase text-accent">
                      {store.businessType.replace(/_/g, ' ')}
                    </Text>
                  ) : null}
                  <Text className="text-xs text-muted">
                    {[store.addressLine1, store.city, store.postalCode].filter(Boolean).join(', ') ||
                      'Address not set'}
                  </Text>
                </View>
                <View className="items-end gap-1">
                  <Switch
                    value={isOpen}
                    trackColor={{ false: '#E8E3FA', true: '#5B33F6' }}
                    thumbColor="#FFFFFF"
                    onValueChange={async (next) => {
                      setStores((prev) =>
                        prev.map((s) => (s.id === store.id ? { ...s, isOpen: next } : s)),
                      );
                      try {
                        await mobileMerchantApi.request(`/merchants/stores/${store.id}/status`, {
                          method: 'PATCH',
                          body: JSON.stringify({ isOpen: next }),
                        });
                        showToast({
                          title: next ? 'Store is now Open' : 'Store is now Closed',
                          tone: 'success',
                        });
                      } catch (err) {
                        setStores((prev) =>
                          prev.map((s) => (s.id === store.id ? { ...s, isOpen: !next } : s)),
                        );
                        showToast({
                          title: 'Status update failed',
                          description: err instanceof Error ? err.message : 'Unable to update store',
                          tone: 'danger',
                        });
                      }
                    }}
                  />
                  <Text className="text-[11px] font-semibold text-muted">
                    {isOpen ? 'Open' : 'Closed'}
                  </Text>
                </View>
              </View>
            </Card>
          );
        })
      )}

      <View className="flex-row gap-2">
        <Button
          variant="secondary"
          className="flex-1 rounded-full"
          onPress={() => router.push('/offers')}
        >
          <Button.Label>Manage Offers</Button.Label>
        </Button>
        <Button
          variant="secondary"
          className="flex-1 rounded-full"
          onPress={() => router.push('/analytics')}
        >
          <Button.Label>View Analytics</Button.Label>
        </Button>
      </View>
    </ScrollView>
  );
}
