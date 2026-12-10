import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, Switch, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Button, Card, Input } from 'heroui-native';
import type { VerificationStatus } from '@org/constants';
import {
  AppEmptyState,
  BrandHeader,
  VerificationStatusBanner,
  detectCurrentLocation,
  geocodeAddress,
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
  const [merchantId, setMerchantId] = useState<string | null>(null);
  const [showAddBranch, setShowAddBranch] = useState(false);
  const [branchName, setBranchName] = useState('');
  const [branchAddress, setBranchAddress] = useState('');
  const [branchCity, setBranchCity] = useState('');
  const [branchState, setBranchState] = useState('');
  const [branchPostal, setBranchPostal] = useState('');
  const [branchRadius, setBranchRadius] = useState('5');
  const [branchPrepMins, setBranchPrepMins] = useState('20');
  const [branchLat, setBranchLat] = useState<number | null>(null);
  const [branchLng, setBranchLng] = useState<number | null>(null);
  const [creatingBranch, setCreatingBranch] = useState(false);

  const loadStoreProfile = useCallback(async () => {
    try {
      const me = identity ?? (await refreshIdentity());
      const accounts = await mobileMerchantApi
        .request<MerchantAccountRecord[]>('/merchants/mine')
        .catch(() => []);
      const primaryAccount = accounts[0] ?? null;
      setAccount(primaryAccount);

      const resolvedMerchantId =
        primaryAccount?.merchantAccountId ??
        primaryAccount?.id ??
        (me?.merchantMemberships[0] as { merchantAccountId?: string } | undefined)
          ?.merchantAccountId ??
        null;
      setMerchantId(resolvedMerchantId);

      if (resolvedMerchantId) {
        const list = await mobileMerchantApi
          .request<MerchantStoreRecord[]>(`/merchants/${resolvedMerchantId}/stores`)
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

      <View className="flex-row items-center justify-between">
        <Text className="text-base font-bold text-foreground">Your Storefronts</Text>
        {merchantId ? (
          <Button
            size="sm"
            variant={showAddBranch ? 'secondary' : 'primary'}
            className="rounded-full"
            onPress={() => setShowAddBranch((prev) => !prev)}
          >
            <Button.Label>{showAddBranch ? 'Cancel' : '+ Add Branch'}</Button.Label>
          </Button>
        ) : null}
      </View>

      {showAddBranch && merchantId ? (
        <Card className="rounded-3xl border border-accent/40 bg-surface p-4">
          <View className="gap-3">
            <View className="flex-row items-center justify-between">
              <Text className="text-sm font-bold text-foreground">New Store Branch</Text>
              <Button
                size="sm"
                variant="ghost"
                onPress={async () => {
                  const loc = await detectCurrentLocation();
                  if (loc) {
                    setBranchLat(loc.latitude);
                    setBranchLng(loc.longitude);
                    if (loc.displayName && !branchAddress) setBranchAddress(loc.displayName);
                    if (loc.city && !branchCity) setBranchCity(loc.city);
                    if (loc.state && !branchState) setBranchState(loc.state);
                    if (loc.postalCode && !branchPostal) setBranchPostal(loc.postalCode);
                    showToast({ title: 'Branch GPS captured', tone: 'success' });
                  } else {
                    showToast({ title: 'GPS unavailable', description: 'Enter address to geocode.', tone: 'warning' });
                  }
                }}
              >
                <Button.Label>Detect GPS</Button.Label>
              </Button>
            </View>
            <Input value={branchName} onChangeText={setBranchName} placeholder="Branch name" />
            <Input value={branchAddress} onChangeText={setBranchAddress} placeholder="Street address" />
            <View className="flex-row gap-2">
              <View className="flex-1">
                <Input value={branchCity} onChangeText={setBranchCity} placeholder="City" />
              </View>
              <View className="flex-1">
                <Input value={branchState} onChangeText={setBranchState} placeholder="State" />
              </View>
            </View>
            <View className="flex-row gap-2">
              <View className="flex-1">
                <Input value={branchPostal} onChangeText={setBranchPostal} placeholder="Postal code" />
              </View>
              <View className="flex-1">
                <Input value={branchRadius} onChangeText={setBranchRadius} keyboardType="numeric" placeholder="Radius (km)" />
              </View>
              <View className="flex-1">
                <Input value={branchPrepMins} onChangeText={setBranchPrepMins} keyboardType="numeric" placeholder="Prep (min)" />
              </View>
            </View>
            <Button
              className="rounded-full"
              isDisabled={creatingBranch || !branchName.trim() || !branchAddress.trim()}
              onPress={async () => {
                setCreatingBranch(true);
                try {
                  let lat = branchLat;
                  let lng = branchLng;
                  if (lat === null || lng === null) {
                    const fullAddr = [branchAddress, branchCity, branchState, branchPostal].filter(Boolean).join(', ');
                    const geo = await geocodeAddress(fullAddr);
                    if (geo) {
                      lat = geo.latitude;
                      lng = geo.longitude;
                    }
                  }
                  if (lat === null || lng === null) {
                    showToast({
                      title: 'Location required',
                      description: 'Use Detect GPS or enter a more specific address.',
                      tone: 'warning',
                    });
                    return;
                  }
                  await mobileMerchantApi.request(`/merchants/${merchantId}/stores`, {
                    method: 'POST',
                    body: JSON.stringify({
                      name: branchName.trim(),
                      addressLine1: branchAddress.trim(),
                      city: branchCity.trim() || undefined,
                      state: branchState.trim() || undefined,
                      postalCode: branchPostal.trim() || undefined,
                      latitude: lat,
                      longitude: lng,
                      serviceRadiusKm: Math.max(1, Number(branchRadius) || 5),
                      preparationTimeMinutes: Math.max(5, Number(branchPrepMins) || 20),
                    }),
                  });
                  showToast({ title: 'Branch created!', tone: 'success' });
                  setBranchName('');
                  setBranchAddress('');
                  setBranchCity('');
                  setBranchState('');
                  setBranchPostal('');
                  setBranchLat(null);
                  setBranchLng(null);
                  setShowAddBranch(false);
                  await loadStoreProfile();
                } catch (err) {
                  showToast({
                    title: 'Branch creation failed',
                    description: err instanceof Error ? err.message : 'Unable to create branch',
                    tone: 'danger',
                  });
                } finally {
                  setCreatingBranch(false);
                }
              }}
            >
              <Button.Label>{creatingBranch ? 'Creating...' : 'Save Branch'}</Button.Label>
            </Button>
          </View>
        </Card>
      ) : null}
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
