import { useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useCartState, type RideEstimateCardProps, type StoreCardProps } from '@org/app-core';
import type { GeoPoint, RideTripSummary } from '@org/types';
import {
  CatalogItemCard,
  CategoryChips,
  DriverInfoCard,
  RideEstimateCard,
  RideRequestForm,
  SearchBar,
  SegmentedControl,
  SosButton,
  StoreCard,
  TripStatusCard,
  useToast,
} from '@org/ui-mobile';

const CATEGORIES = [
  { id: 'groceries', label: 'Groceries' },
  { id: 'food', label: 'Food' },
  { id: 'pharmacy', label: 'Pharmacy' },
  { id: 'electronics', label: 'Electronics' },
];

const FEATURED_STORES = [
  {
    storeId: 'store-1',
    storeName: 'FreshMart Express',
    brandName: 'FreshMart',
    distanceKm: 1.2,
    isOpen: true,
    latitude: 12.9716,
    longitude: 77.5946,
  },
  {
    storeId: 'store-2',
    storeName: 'Spice Garden Kitchen',
    brandName: 'Spice Garden',
    distanceKm: 2.4,
    isOpen: true,
    latitude: 12.975,
    longitude: 77.599,
  },
] as StoreCardProps['store'][];

const FEATURED_ITEMS = [
  {
    id: 'item-1',
    storeId: 'store-1',
    itemType: 'product',
    name: 'Organic Avocados (2 pcs)',
    description: 'Freshly harvested Hass avocados',
    basePrice: 149,
    isAvailable: true,
    categoryId: 'groceries',
  },
  {
    id: 'item-2',
    storeId: 'store-2',
    itemType: 'product',
    name: 'Artisan Sourdough Loaf',
    description: '48-hour fermented crusty sourdough',
    basePrice: 199,
    isAvailable: true,
    categoryId: 'food',
  },
];

const RIDE_ESTIMATES = [
  { categoryId: 'auto', categoryName: 'Auto', estimatedFare: 85, etaMinutes: 4, currency: 'INR' },
  { categoryId: 'cab', categoryName: 'Mini Cab', estimatedFare: 145, etaMinutes: 6, currency: 'INR' },
] as unknown as RideEstimateCardProps['estimate'][];

export default function CustomerHomeScreen() {
  const { showToast } = useToast();
  const { items: cartItems, addItem, updateQuantity } = useCartState();
  const [mode, setMode] = useState<'delivery' | 'ride'>('delivery');
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [followingIds, setFollowingIds] = useState<string[]>([]);

  const [pickup, setPickup] = useState<GeoPoint | null>({ latitude: 12.9716, longitude: 77.5946 });
  const [dropoff, setDropoff] = useState<GeoPoint | null>({ latitude: 12.9352, longitude: 77.6245 });
  const [selectedRideCategory, setSelectedRideCategory] = useState<string>('auto');
  const [activeTrip, setActiveTrip] = useState<RideTripSummary | null>(null);

  const filteredItems = useMemo(
    () =>
      FEATURED_ITEMS.filter((item) => {
        const matchesSearch = item.name.toLowerCase().includes(search.toLowerCase());
        const matchesCat = !selectedCategory || item.categoryId === selectedCategory;
        return matchesSearch && matchesCat;
      }),
    [search, selectedCategory],
  );

  const ENABLE_PASSENGER_RIDES = process.env['EXPO_PUBLIC_ENABLE_PASSENGER_RIDES'] === 'true';

  return (
    <ScrollView className="flex-1 bg-background" contentContainerClassName="gap-5 p-4 pb-8">
      {ENABLE_PASSENGER_RIDES ? (
        <SegmentedControl
          options={[
            { value: 'delivery', label: 'Delivery' },
            { value: 'ride', label: 'Book a Ride' },
          ]}
          value={mode}
          onChange={(v) => setMode(v as 'delivery' | 'ride')}
        />
      ) : null}

      {mode === 'delivery' || !ENABLE_PASSENGER_RIDES ? (
        <View className="gap-4">
          <SearchBar
            value={search}
            onChangeText={setSearch}
            placeholder="Search stores or items..."
          />

          <CategoryChips
            categories={CATEGORIES}
            selectedId={selectedCategory}
            onSelect={setSelectedCategory}
          />

          <View className="gap-3">
            <Text className="text-base font-semibold text-foreground">Nearby Stores</Text>
            {FEATURED_STORES.map((store) => (
              <StoreCard
                key={store.storeId}
                store={store}
                isFollowing={followingIds.includes(store.storeId)}
                onSelect={() => router.push('/(tabs)/explore')}
                onFollow={(id) =>
                  setFollowingIds((prev) =>
                    prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
                  )
                }
              />
            ))}
          </View>

          <View className="gap-3">
            <Text className="text-base font-semibold text-foreground">Featured Items</Text>
            {filteredItems.map((item) => {
              const inCart = cartItems.find((c) => c.catalogItemId === item.id)?.quantity ?? 0;
              return (
                <CatalogItemCard
                  key={item.id}
                  item={item}
                  quantityInCart={inCart}
                  onAdd={() => {
                    addItem({
                      id: `cart-${item.id}`,
                      catalogItemId: item.id,
                      name: item.name,
                      unitPrice: item.basePrice,
                      quantity: 1,
                    });
                    showToast({ title: 'Added to cart', description: item.name, tone: 'success' });
                  }}
                  onUpdateQuantity={(_id, qty) => updateQuantity(item.id, qty)}
                />
              );
            })}
          </View>
        </View>
      ) : (
        <View className="gap-4">
          <RideRequestForm
            categories={RIDE_ESTIMATES.map((e) => ({
              id: e.categoryId,
              name: e.categoryName,
              code: e.categoryId.toUpperCase(),
              vehicleType: e.categoryId,
            }))}
            pickup={pickup}
            dropoff={dropoff}
            onPickupChange={(pt) => setPickup(pt)}
            onDropoffChange={(pt) => setDropoff(pt)}
            onEstimate={() => {
              const est = RIDE_ESTIMATES.find((e) => e.categoryId === selectedRideCategory) ?? RIDE_ESTIMATES[0];
              setActiveTrip({
                id: 'trip-active-1',
                rideRequestId: 'req-1',
                customerId: 'cust-1',
                partnerId: 'part-1',
                categoryId: est.categoryId,
                status: 'completed',
                pickupAddress: 'Current Location',
                dropoffAddress: 'Destination',
                estimatedFare: '85',
                finalFare: null,
                currency: est.currency,
                createdAt: new Date().toISOString(),
              });
              showToast({ title: 'Ride Requested', description: 'Driver is on the way', tone: 'info' });
            }}
          />

          <View className="gap-2.5">
            {RIDE_ESTIMATES.map((estimate) => (
              <RideEstimateCard
                key={estimate.categoryId}
                estimate={estimate}
                selected={selectedRideCategory === estimate.categoryId}
                onSelect={setSelectedRideCategory}
              />
            ))}
          </View>

          {activeTrip ? (
            <View className="gap-3">
              <TripStatusCard
                trip={activeTrip}
                onCancel={() => {
                  setActiveTrip(null);
                  showToast({ title: 'Ride Cancelled', tone: 'warning' });
                }}
                onSafetyReport={() =>
                  showToast({ title: 'Safety Report', description: 'Support team notified', tone: 'danger' })
                }
              />
              <DriverInfoCard name="Rohan Kumar" vehicleLabel="White Swift • KA-01-AB-1234" rating={4.9} />
              <SosButton
                onPress={() =>
                  showToast({ title: 'SOS Triggered', description: 'Emergency contacts alerted', tone: 'danger' })
                }
              />
            </View>
          ) : null}
        </View>
      )}
    </ScrollView>
  );
}
