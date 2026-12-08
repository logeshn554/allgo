import { useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useCartState, type StoreCardProps } from '@org/app-core';
import type { OrderSummary, RideTripSummary } from '@org/types';
import {
  CatalogItemCard,
  CategoryChips,
  OrderCard,
  OrderDetailHeader,
  OrderItemsList,
  OrderReviewPrompt,
  OrderStatusTimeline,
  RideHistoryItem,
  SearchBar,
  SegmentedControl,
  StoreCard,
  useToast,
} from '@org/ui-mobile';

const CATEGORIES = [
  { id: 'all', label: 'All' },
  { id: 'groceries', label: 'Groceries' },
  { id: 'food', label: 'Food' },
];

const STORES = [
  {
    storeId: 'store-1',
    storeName: 'FreshMart Express',
    brandName: 'FreshMart',
    distanceKm: 1.2,
    isOpen: true,
    latitude: 12.9716,
    longitude: 77.5946,
  },
] as StoreCardProps['store'][];

const CATALOG_ITEMS = [
  {
    id: 'featured',
    storeId: 'store-1',
    itemType: 'product',
    name: 'Cold Brew Coffee Pack',
    description: 'Smooth 18-hour steeped arabica',
    basePrice: 249,
    isAvailable: true,
    categoryId: 'food',
  },
];

const SAMPLE_ORDER = {
  id: 'ord-98765432',
  orderNumber: 'ORD-9876',
  status: 'delivered',
  totalAmount: '448',
  currency: 'INR',
  createdAt: new Date().toISOString(),
} as OrderSummary;

const SAMPLE_RIDE_HISTORY: RideTripSummary[] = [
  {
    id: 'ride-101',
    rideRequestId: 'req-101',
    customerId: 'cust-1',
    partnerId: 'part-1',
    categoryId: 'auto',
    status: 'completed',
    pickupAddress: 'Indiranagar 100ft Rd',
    dropoffAddress: 'MG Road Metro',
    estimatedFare: '120',
    finalFare: '125',
    currency: 'INR',
    createdAt: new Date().toISOString(),
  },
];

export default function CustomerExploreScreen() {
  const { showToast } = useToast();
  const { items: cartItems, addItem, updateQuantity } = useCartState();
  const [section, setSection] = useState<'catalog' | 'orders' | 'rides'>('catalog');
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);

  const filteredCatalog = useMemo(
    () =>
      CATALOG_ITEMS.filter(
        (item) =>
          item.name.toLowerCase().includes(search.toLowerCase()) &&
          (!selectedCategory || selectedCategory === 'all' || item.categoryId === selectedCategory),
      ),
    [search, selectedCategory],
  );

  return (
    <ScrollView className="flex-1 bg-background" contentContainerClassName="gap-5 p-4 pb-8">
      <SegmentedControl
        options={[
          { value: 'catalog', label: 'Catalog' },
          { value: 'orders', label: 'Orders' },
          { value: 'rides', label: 'Rides' },
        ]}
        value={section}
        onChange={(v) => setSection(v as 'catalog' | 'orders' | 'rides')}
      />

      {section === 'catalog' ? (
        <View className="gap-4">
          <SearchBar value={search} onChangeText={setSearch} placeholder="Search catalog..." />
          <CategoryChips
            categories={CATEGORIES}
            selectedId={selectedCategory}
            onSelect={setSelectedCategory}
          />
          {STORES.map((store) => (
            <StoreCard
              key={store.storeId}
              store={store}
              onSelect={() => router.push('/products/featured')}
            />
          ))}
          {filteredCatalog.map((item) => {
            const qty = cartItems.find((c) => c.catalogItemId === item.id)?.quantity ?? 0;
            return (
              <CatalogItemCard
                key={item.id}
                item={item}
                quantityInCart={qty}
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
                onUpdateQuantity={(_id, q) => updateQuantity(item.id, q)}
              />
            );
          })}
        </View>
      ) : null}

      {section === 'orders' ? (
        <View className="gap-4">
          <OrderDetailHeader order={SAMPLE_ORDER} />
          <OrderCard
            order={SAMPLE_ORDER}
            actionLabel="Track"
            onAction={() => showToast({ title: 'Tracking Order', tone: 'info' })}
          />
          <OrderStatusTimeline status={SAMPLE_ORDER.status} />
          <OrderItemsList
            items={[{ id: '1', name: 'Cold Brew Coffee Pack', quantity: 1, unitPrice: 249 }]}
            currency="INR"
          />
          <OrderReviewPrompt
            onSubmit={(_rating, _comment) => {
              showToast({ title: 'Review Submitted', description: 'Thank you for your feedback!', tone: 'success' });
            }}
          />
        </View>
      ) : null}

      {section === 'rides' ? (
        <View className="gap-3">
          <Text className="text-base font-semibold text-foreground">Past Rides</Text>
          {SAMPLE_RIDE_HISTORY.map((trip) => (
            <RideHistoryItem
              key={trip.id}
              trip={trip}
              onPress={() => showToast({ title: 'Ride Receipt', description: trip.dropoffAddress, tone: 'info' })}
            />
          ))}
        </View>
      ) : null}
    </ScrollView>
  );
}
