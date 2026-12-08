import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { useCartState } from '@org/app-core';
import { AppEmptyState, CartDrawer, CartLineItem, PriceSummary } from '@org/ui-mobile';
import { Button } from 'heroui-native/button';

const INITIAL_CART_ITEMS = [
  { id: 'cart-1', catalogItemId: 'item-1', name: 'Organic Avocados (2 pcs)', unitPrice: 149, quantity: 1 },
  { id: 'cart-2', catalogItemId: 'item-2', name: 'Artisan Sourdough Loaf', unitPrice: 199, quantity: 1 },
];

export default function CustomerCartScreen() {
  const { items, summary, updateQuantity, removeItem } = useCartState(INITIAL_CART_ITEMS);
  const [drawerOpen, setDrawerOpen] = useState(false);

  return (
    <ScrollView className="flex-1 bg-background" contentContainerClassName="gap-4 p-4 pb-8">
      {items.length === 0 ? (
        <AppEmptyState
          title="Your cart is empty"
          description="Browse stores and add items to get started."
          action={
            <Button onPress={() => router.push('/(tabs)/explore')}>Explore Catalog</Button>
          }
        />
      ) : (
        <View className="gap-4">
          <View className="gap-2.5">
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

          <Button onPress={() => router.push('/checkout')}>Proceed to Checkout</Button>
          <Button variant="secondary" onPress={() => setDrawerOpen(true)}>
            Preview Cart Drawer
          </Button>
        </View>
      )}

      <CartDrawer
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        items={items}
        summary={summary}
        onUpdateQuantity={updateQuantity}
        onRemoveItem={removeItem}
        onCheckout={() => {
          setDrawerOpen(false);
          router.push('/checkout');
        }}
      />
    </ScrollView>
  );
}
