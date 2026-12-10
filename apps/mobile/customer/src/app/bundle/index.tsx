import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Button, Card } from 'heroui-native';
import type { NearbyStoreResult } from '@org/types';
import {
  AddressPicker,
  AppEmptyState,
  BrandHeader,
  BundleDeliveryCard,
  useToast,
} from '@org/ui-mobile';
import { mobileCustomerApi } from '../../lib/auth';
import { useSession } from '../../store/session';

interface CustomerAddressSummary {
  id: string;
  label: string;
  addressLine1: string;
  city: string;
  latitude: number;
  longitude: number;
  isDefault: boolean;
}

export default function CustomerBundleCheckoutScreen() {
  const { showToast } = useToast();
  const { identity } = useSession();
  const [stores, setStores] = useState<NearbyStoreResult[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [addresses, setAddresses] = useState<CustomerAddressSummary[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const lat = identity?.customerProfile?.defaultLatitude ?? 11.0168;
  const lon = identity?.customerProfile?.defaultLongitude ?? 76.9558;

  useEffect(() => {
    void Promise.all([
      mobileCustomerApi
        .request<NearbyStoreResult[]>(`/discovery/nearby?latitude=${lat}&longitude=${lon}`)
        .catch(() => []),
      mobileCustomerApi.request<CustomerAddressSummary[]>('/customers/addresses').catch(() => []),
    ])
      .then(([storeList, addressList]) => {
        setStores(storeList);
        setAddresses(addressList);
        const preferred = addressList.find((a) => a.isDefault) ?? addressList[0];
        if (preferred) setSelectedAddressId(preferred.id);
        return null;
      })
      .finally(() => setLoading(false));
  }, [lat, lon]);

  const toggleStore = (storeId: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(storeId)) return prev.filter((id) => id !== storeId);
      if (prev.length >= 3) {
        showToast({
          title: 'Max 3 stores per bundle',
          description: 'Select 2 or 3 stores for a single-driver bundle delivery.',
          tone: 'warning',
        });
        return prev;
      }
      return [...prev, storeId];
    });
  };

  const selectedStores = stores.filter((s) => selectedIds.includes(s.storeId));
  // Grocery/retail picked up first, hot food last
  const orderedStops = [...selectedStores]
    // oxlint-disable-next-line unicorn/no-array-sort
    .sort((a, b) => {
      const aFood = a.businessType === 'restaurant' || a.businessType === 'home_kitchen' ? 2 : 1;
      const bFood = b.businessType === 'restaurant' || b.businessType === 'home_kitchen' ? 2 : 1;
      return aFood - bFood;
    })
    .map((store, idx) => ({
      id: store.storeId,
      stopSequence: idx + 1,
      storeName: store.storeName,
      orderType:
        store.businessType === 'restaurant' || store.businessType === 'home_kitchen'
          ? 'food'
          : 'grocery',
      status: 'pending' as const,
      distanceLabel:
        store.distanceKm !== null && store.distanceKm !== undefined
          ? `${store.distanceKm.toFixed(1)} km`
          : undefined,
    }));

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator size="large" />
      </View>
    );
  }

  return (
    <ScrollView className="flex-1 bg-background" contentContainerClassName="gap-4 p-4 pb-10">
      <BrandHeader subtitle="BUNDLE FOOD + GROCERIES • 1 DELIVERY FEE" />

      <Text className="text-base font-bold text-foreground">
        Select 2–3 Stores with Active Carts
      </Text>
      {stores.length === 0 ? (
        <AppEmptyState
          title="No nearby stores found"
          description="Add items to carts from 2 or more stores to bundle them into one delivery."
        />
      ) : (
        <View className="gap-2">
          {stores.map((store) => {
            const active = selectedIds.includes(store.storeId);
            return (
              <Card
                key={store.storeId}
                className={`rounded-2xl border p-3 ${
                  active ? 'border-accent bg-surface-secondary' : 'border-border bg-surface'
                }`}
              >
                <View className="flex-row items-center justify-between gap-3">
                  <View className="flex-1">
                    <Text className="text-sm font-bold text-foreground">{store.storeName}</Text>
                    <Text className="text-xs text-muted">
                      {store.businessType.replace('_', ' ').toUpperCase()}
                    </Text>
                  </View>
                  <Button
                    size="sm"
                    variant={active ? 'primary' : 'secondary'}
                    className="rounded-full"
                    onPress={() => toggleStore(store.storeId)}
                  >
                    <Button.Label>{active ? 'Selected' : 'Add'}</Button.Label>
                  </Button>
                </View>
              </Card>
            );
          })}
        </View>
      )}

      {orderedStops.length >= 2 ? (
        <BundleDeliveryCard
          title="Smart Pickup Sequence (Groceries First, Hot Food Last)"
          summaryText={`${orderedStops.length} Stops • 1 Partner`}
          stops={orderedStops}
          dropoffAddress={
            addresses.find((a) => a.id === selectedAddressId)?.addressLine1 ??
            'Select address below'
          }
        />
      ) : null}

      <Text className="text-base font-bold text-foreground">Delivery Address</Text>
      <AddressPicker
        addresses={addresses}
        selectedId={selectedAddressId ?? undefined}
        onSelect={setSelectedAddressId}
      />

      <Button
        className="rounded-full"
        isDisabled={submitting || orderedStops.length < 2 || !selectedAddressId}
        onPress={async () => {
          if (!selectedAddressId || orderedStops.length < 2) return;
          setSubmitting(true);
          try {
            await mobileCustomerApi.request('/orders/bundle', {
              method: 'POST',
              body: JSON.stringify({
                stores: orderedStops.map((s) => ({
                  storeId: s.id,
                  orderType: s.orderType === 'food' ? 'food' : 'grocery',
                })),
                addressId: selectedAddressId,
                paymentMethod: 'online',
                idempotencyKey: `bnd-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
              }),
            });
            showToast({
              title: 'Bundle order placed',
              description: 'One partner will pick up all selected stores in sequence.',
              tone: 'success',
            });
            router.replace('/(tabs)/explore');
          } catch (err) {
            showToast({
              title: 'Bundle checkout failed',
              description:
                err instanceof Error
                  ? err.message
                  : 'Ensure each selected store has items in your cart.',
              tone: 'danger',
            });
          } finally {
            setSubmitting(false);
          }
        }}
      >
        <Button.Label>
          {submitting ? 'Placing Bundle...' : 'Place Single-Driver Bundle Order'}
        </Button.Label>
      </Button>
    </ScrollView>
  );
}
