import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import type { NearbyStoreResult } from '@org/types';
import { AppEmptyState, SearchBar, StoreCard, useToast } from '@org/ui-mobile';
import { mobileCustomerApi } from '../../../lib/auth';
import { useSession } from '../../../store/session';

export default function CustomerHomeScreen() {
  const { showToast } = useToast();
  const { identity } = useSession();
  const [search, setSearch] = useState('');
  const [stores, setStores] = useState<NearbyStoreResult[]>([]);
  const [loading, setLoading] = useState(true);

  const lat = identity?.customerProfile?.defaultLatitude ?? 12.9716;
  const lon = identity?.customerProfile?.defaultLongitude ?? 77.5946;

  useEffect(() => {
    void mobileCustomerApi
      .request<NearbyStoreResult[]>(`/discovery/nearby?latitude=${lat}&longitude=${lon}`)
      .then(setStores)
      .catch((err) => {
        showToast({
          title: 'Discovery unavailable',
          description: err instanceof Error ? err.message : 'Unable to load nearby stores',
          tone: 'danger',
        });
      })
      .finally(() => setLoading(false));
  }, [lat, lon, showToast]);

  const filtered = stores.filter((s) =>
    s.storeName.toLowerCase().includes(search.trim().toLowerCase()),
  );

  return (
    <ScrollView className="flex-1 bg-background" contentContainerClassName="gap-4 p-4 pb-8">
      <SearchBar
        value={search}
        onChangeText={setSearch}
        placeholder="Search nearby stores..."
      />

      <Text className="text-lg font-semibold text-foreground">Nearby Stores</Text>

      {loading ? (
        <View className="py-8 items-center">
          <ActivityIndicator size="large" />
        </View>
      ) : filtered.length === 0 ? (
        <AppEmptyState
          title="No stores found"
          description="Try a different search or check back shortly."
        />
      ) : (
        filtered.map((store) => (
          <StoreCard
            key={store.storeId}
            store={store}
            onSelect={(id) => router.push(`/stores/${id}`)}
          />
        ))
      )}
    </ScrollView>
  );
}
