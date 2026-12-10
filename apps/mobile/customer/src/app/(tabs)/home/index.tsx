import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import type { NearbyStoreResult } from '@org/types';
import {
  AppEmptyState,
  BrandHeader,
  BundlePromoBanner,
  SearchBar,
  ServiceCategoryGrid,
  StoreCard,
  useToast,
} from '@org/ui-mobile';
import { mobileCustomerApi } from '../../../lib/auth';
import { useSession } from '../../../store/session';

type CategoryFilter = 'all' | 'food' | 'grocery';

export default function CustomerHomeScreen() {
  const { showToast } = useToast();
  const { identity } = useSession();
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [stores, setStores] = useState<NearbyStoreResult[]>([]);
  const [loading, setLoading] = useState(true);

  const rawLat = identity?.customerProfile?.defaultLatitude;
  const rawLon = identity?.customerProfile?.defaultLongitude;
  const lat = rawLat !== null && rawLat !== undefined && rawLat !== 0 ? rawLat : 12.9716;
  const lon = rawLon !== null && rawLon !== undefined && rawLon !== 0 ? rawLon : 77.5946;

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

  const filtered = stores.filter((s) => {
    const matchesSearch = s.storeName.toLowerCase().includes(search.trim().toLowerCase());
    if (!matchesSearch) return false;
    if (categoryFilter === 'food') {
      return s.businessType === 'restaurant' || s.businessType === 'home_kitchen';
    }
    if (categoryFilter === 'grocery') {
      return s.businessType !== 'restaurant' && s.businessType !== 'home_kitchen';
    }
    return true;
  });

  return (
    <ScrollView className="flex-1 bg-background" contentContainerClassName="gap-4 p-4 pb-8">
      <BrandHeader subtitle="YOUR EVERYDAY, DELIVERED" />

      <SearchBar
        value={search}
        onChangeText={setSearch}
        placeholder="Search food, groceries, rides..."
      />

      <ServiceCategoryGrid
        onSelectFood={() => setCategoryFilter((prev) => (prev === 'food' ? 'all' : 'food'))}
        onSelectGrocery={() =>
          setCategoryFilter((prev) => (prev === 'grocery' ? 'all' : 'grocery'))
        }
        onSelectRides={() => router.push('/rides')}
        onSelectParcel={() => router.push('/parcel')}
        onSelectBundle={() => router.push('/bundle')}
      />

      <BundlePromoBanner onPress={() => router.push('/bundle')} />

      <View className="flex-row items-center justify-between">
        <Text className="text-lg font-bold text-foreground">
          {categoryFilter === 'food'
            ? 'Nearby Restaurants'
            : categoryFilter === 'grocery'
              ? 'Nearby Groceries'
              : 'Nearby Stores'}
        </Text>
        {categoryFilter !== 'all' ? (
          <Text
            onPress={() => setCategoryFilter('all')}
            className="text-xs font-semibold text-accent"
          >
            Show All
          </Text>
        ) : null}
      </View>

      {loading ? (
        <View className="items-center py-8">
          <ActivityIndicator size="large" />
        </View>
      ) : filtered.length === 0 ? (
        <AppEmptyState
          title="No stores found"
          description="Try a different search or filter, or check back shortly."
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
