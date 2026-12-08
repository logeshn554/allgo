import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useCartState } from '@org/app-core';
import { AddressPicker, CartLineItem, PriceSummary, useToast } from '@org/ui-mobile';
import { Button } from 'heroui-native/button';

const SAVED_ADDRESSES = [
  {
    id: 'addr-1',
    label: 'Home',
    addressLine1: '42, 100 Feet Road, Indiranagar',
    city: 'Bengaluru',
    latitude: 12.9716,
    longitude: 77.5946,
    isDefault: true,
  },
  {
    id: 'addr-2',
    label: 'Work',
    addressLine1: '9th Floor, Prestige Tech Park, Outer Ring Road',
    city: 'Bengaluru',
    latitude: 12.9352,
    longitude: 77.6245,
    isDefault: false,
  },
];

export default function CheckoutScreen() {
  const { showToast } = useToast();
  const { items, summary, updateQuantity, removeItem, clear } = useCartState([
    { id: 'cart-1', catalogItemId: 'item-1', name: 'Organic Avocados (2 pcs)', unitPrice: 149, quantity: 1 },
  ]);
  const [selectedAddressId, setSelectedAddressId] = useState<string>(SAVED_ADDRESSES[0].id);

  return (
    <ScrollView className="flex-1 bg-background" contentContainerClassName="gap-5 p-4 pb-8">
      <View className="gap-2">
        <Text className="text-base font-semibold text-foreground">Delivery Address</Text>
        <AddressPicker
          addresses={SAVED_ADDRESSES}
          selectedId={selectedAddressId}
          onSelect={setSelectedAddressId}
          onAddNew={() =>
            showToast({ title: 'Add Address', description: 'Address form coming soon', tone: 'info' })
          }
        />
      </View>

      <View className="gap-2.5">
        <Text className="text-base font-semibold text-foreground">Order Items</Text>
        {items.map((item) => (
          <CartLineItem
            key={item.catalogItemId}
            item={item}
            onUpdateQuantity={(qty) => updateQuantity(item.catalogItemId, qty)}
            onRemove={() => removeItem(item.catalogItemId)}
          />
        ))}
      </View>

      <PriceSummary summary={summary} currency="INR" />

      <Button
        onPress={() => {
          clear();
          showToast({ title: 'Order Placed', description: 'Your order is confirmed!', tone: 'success' });
          router.replace('/(tabs)/home');
        }}
      >
        Place Order
      </Button>
    </ScrollView>
  );
}
