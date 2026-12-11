import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import type { NearbyStoreResult } from '@org/types';
import {
  AppEmptyState,
  BrandHeader,
  BundlePromoBanner,
  SearchBar,
  ServiceCategoryGrid,
  StoreCard,
  detectCurrentLocation,
  isValidGeoPoint,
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
  const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(() =>
    isValidGeoPoint(rawLat, rawLon) ? { latitude: rawLat as number, longitude: rawLon as number } : null,
  );
  const [locationLabel, setLocationLabel] = useState<string>('Detecting location...');

  const resolveCustomerLocation = useCallback(async () => {
    if (isValidGeoPoint(rawLat, rawLon)) {
      setCoords({ latitude: rawLat as number, longitude: rawLon as number });
      setLocationLabel('Saved Delivery Area');
      return;
    }
    const detected = await detectCurrentLocation();
    if (detected) {
      setCoords({ latitude: detected.latitude, longitude: detected.longitude });
      setLocationLabel(detected.city || detected.displayName);
      return;
    }
    try {
      const addresses = await mobileCustomerApi.request<
        Array<{ latitude?: number; longitude?: number; city?: string; isDefault?: boolean }>
      >('/customers/addresses');
      const preferred = addresses.find((a) => a.isDefault) ?? addresses[0];
      if (preferred && isValidGeoPoint(preferred.latitude, preferred.longitude)) {
        setCoords({ latitude: preferred.latitude as number, longitude: preferred.longitude as number });
        setLocationLabel(preferred.city || 'Saved Delivery Area');
        return;
      }
    } catch {
      // Ignore address lookup failure
    }
    setLocationLabel('Set a delivery address in Profile to discover nearby stores');
    setLoading(false);
  }, [rawLat, rawLon]);

  useEffect(() => {
    void resolveCustomerLocation();
  }, [resolveCustomerLocation]);

  useEffect(() => {
    if (!coords) return;
    setLoading(true);
    void mobileCustomerApi
      .request<NearbyStoreResult[]>(
        `/discovery/nearby?latitude=${coords.latitude}&longitude=${coords.longitude}`,
      )
      .then(setStores)
      .catch((err) => {
        showToast({
          title: 'Discovery unavailable',
          description: err instanceof Error ? err.message : 'Unable to load nearby stores',
          tone: 'danger',
        });
      })
      .finally(() => setLoading(false));
  }, [coords, showToast]);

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
      <BrandHeader subtitle={locationLabel} />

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

      <Pressable
        onPress={() => router.push('/bundle')}
        className="overflow-hidden rounded-3xl border border-border bg-surface shadow-sm"
      >
        <Image
          source={require('../../../../assets/images/hero-superapp.jpg')}
          className="h-44 w-full"
          resizeMode="cover"
        />
        <View className="gap-1.5 p-4">
          <Text className="text-[11px] font-bold uppercase tracking-wider text-accent">
            ALLGO UNIFIED SUPER-APP
          </Text>
          <Text className="text-base font-bold text-foreground">
            Food, 15-Min Grocery, Porter Parcels &amp; Instant Rides
          </Text>
          <Text className="text-xs text-muted">
            Tap to combine Food + Grocery in 1 single-rider delivery and save on fees.
          </Text>
        </View>
      </Pressable>

      <BundlePromoBanner onPress={() => router.push('/bundle')} />

      <Pressable
        onPress={() => router.push('/rides')}
        className="overflow-hidden rounded-3xl border border-border bg-surface shadow-sm"
      >
        <Image
          source={require('../../../../assets/images/innovation-bundle-ride.jpg')}
          className="h-36 w-full"
          resizeMode="cover"
        />
        <View className="flex-row items-center justify-between gap-3 p-3.5">
          <View className="flex-1 gap-0.5">
            <Text className="text-xs font-bold text-foreground">
              Delivery + Ride Handoff &amp; Pit-Stop
            </Text>
            <Text className="text-[11px] text-muted">
              Book a ride with your arriving delivery partner or add a 3-min store stop.
            </Text>
          </View>
          <View className="rounded-full bg-accent px-3 py-1.5">
            <Text className="text-xs font-semibold text-accent-foreground">Ride</Text>
          </View>
        </View>
      </Pressable>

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
