import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Button, Card } from 'heroui-native';
import type { NearbyStoreResult } from '@org/types';
import { AppEmptyState, BrandHeader, SearchBar, StoreCard, useToast } from '@org/ui-mobile';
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
      <BrandHeader subtitle="YOUR EVERYDAY, DELIVERED" />

      <SearchBar
        value={search}
        onChangeText={setSearch}
        placeholder="Search food, groceries, rides..."
      />

      <Card className="rounded-3xl border border-border bg-surface p-3.5">
        <View className="flex-row flex-wrap gap-2">
          <Button
            size="sm"
            className="flex-1 rounded-full"
            onPress={() => router.push('/bundle')}
          >
            <Button.Label>Food + Grocery Bundle</Button.Label>
          </Button>
          <Button
            size="sm"
            variant="secondary"
            className="flex-1 rounded-full"
            onPress={() => router.push('/rides')}
          >
            <Button.Label>Bike & Car Rides</Button.Label>
          </Button>
        </View>
      </Card>

      <Text className="text-lg font-bold text-foreground">Nearby Stores</Text>

      {loading ? (
        <View className="items-center py-8">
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
