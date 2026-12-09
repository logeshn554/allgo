import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { AppEmptyState, SearchBar, StoreCard, useToast } from '@org/ui-mobile';
import { mobileCustomerApi } from '../../../lib/auth';

interface NearbyStore {
  storeId: string;
  storeName: string;
  city?: string;
  rating?: number;
  etaMinutes?: number;
}

export default function CustomerHomeScreen() {
  const { showToast } = useToast();
  const [search, setSearch] = useState('');
  const [stores, setStores] = useState<NearbyStore[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void mobileCustomerApi
      .request<NearbyStore[]>('/discovery/nearby')
      .then(setStores)
      .catch((err) => {
        showToast({
          title: 'Discovery unavailable',
          description: err instanceof Error ? err.message : 'Unable to load nearby stores',
          tone: 'danger',
        });
      })
      .finally(() => setLoading(false));
  }, [showToast]);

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
            store={{
              id: store.storeId,
              name: store.storeName,
              subtitle: store.city ?? 'Nearby',
              rating: store.rating,
              etaMinutes: store.etaMinutes,
            }}
            onPress={() => router.push(`/stores/${store.storeId}`)}
          />
        ))
      )}
    </ScrollView>
  );
}
