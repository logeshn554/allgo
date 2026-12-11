import { useEffect, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Button } from 'heroui-native';
import { AppEmptyState, CartLineItem, PriceSummary, paiseToRupees, roundMoney, useToast } from '@org/ui-mobile';
import { useSession } from '../../../store/session';

export default function CustomerCartScreen() {
  const { showToast } = useToast();
  const {
    cartsByStore,
    activeCart,
    cartLoading,
    cartError,
    loadAllCarts,
    setActiveCartStore,
    updateLineQuantity,
    removeLineItem,
  } = useSession();
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    void loadAllCarts().catch(() => undefined);
  }, [loadAllCarts]);

  const storeCarts = Object.values(cartsByStore);
  const cartItems = activeCart?.items ?? [];
  const subtotal = paiseToRupees(activeCart?.subtotalPaise ?? 0);
  const deliveryFee = cartItems.length > 0 ? 25 : 0;
  const taxAmount = roundMoney(subtotal * 0.05);

  if (cartLoading && storeCarts.length === 0) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator size="large" />
      </View>
    );
  }

  if (cartError && storeCarts.length === 0) {
    return (
      <View className="flex-1 justify-center bg-background p-4">
        <AppEmptyState
          title="Unable to load cart"
          description={cartError}
          action={
            <Button onPress={() => void loadAllCarts().catch(() => undefined)}>
              <Button.Label>Retry</Button.Label>
            </Button>
          }
        />
      </View>
    );
  }

  if (cartItems.length === 0) {
    return (
      <View className="flex-1 justify-center bg-background p-4">
        <AppEmptyState
          title="Your cart is empty"
          description="Browse nearby stores to add items to your cart."
          action={
            <Button onPress={() => router.push('/(tabs)/home')}>
              <Button.Label>Explore Stores</Button.Label>
            </Button>
          }
        />
      </View>
    );
  }

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerClassName="gap-4 p-4 pb-8"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={async () => {
            setRefreshing(true);
            await loadAllCarts().catch(() => undefined);
            setRefreshing(false);
          }}
        />
      }
    >
      <Text className="text-lg font-semibold text-foreground">
        {activeCart?.storeName ? `${activeCart.storeName} · Cart` : 'Your Cart'}
      </Text>

      {storeCarts.length > 1 ? (
        <View className="gap-2">
          <Text className="text-xs font-medium text-muted">
            Switch Store Cart ({storeCarts.length} saved)
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} className="flex-row gap-2">
            {storeCarts.map((sc) => {
              const selected = sc.storeId === activeCart?.storeId;
              return (
                <Button
                  key={sc.storeId}
                  size="sm"
                  variant={selected ? 'primary' : 'secondary'}
                  className="mr-2 rounded-full"
                  onPress={() => setActiveCartStore(sc.storeId)}
                >
                  <Button.Label>
                    {sc.storeName} ({sc.itemCount})
                  </Button.Label>
                </Button>
              );
            })}
          </ScrollView>
        </View>
      ) : null}

      {cartItems.map((item) => (
        <CartLineItem
          key={item.lineItemId}
          item={{
            id: item.lineItemId,
            catalogItemId: item.catalogItemId,
            name: item.name,
            unitPrice: paiseToRupees(item.unitPricePaise),
            quantity: item.quantity,
          }}
          onUpdateQuantity={(qty) => {
            void updateLineQuantity({
              storeId: item.storeId,
              lineItemId: item.lineItemId,
              quantity: qty,
            }).catch((err) => {
              showToast({
                title: 'Update failed',
                description: err instanceof Error ? err.message : 'Unable to update quantity',
                tone: 'danger',
              });
            });
          }}
          onRemove={() => {
            void removeLineItem({
              storeId: item.storeId,
              lineItemId: item.lineItemId,
            }).catch((err) => {
              showToast({
                title: 'Remove failed',
                description: err instanceof Error ? err.message : 'Unable to remove item',
                tone: 'danger',
              });
            });
          }}
        />
      ))}

      <PriceSummary
        summary={{
          subtotal,
          deliveryFee,
          taxAmount,
          discountAmount: 0,
          totalAmount: roundMoney(subtotal + deliveryFee + taxAmount),
        }}
      />

      <Button onPress={() => router.push('/checkout')}>
        <Button.Label>Proceed to Checkout</Button.Label>
      </Button>

      {storeCarts.length > 1 ? (
        <Button variant="secondary" onPress={() => router.push('/bundle')}>
          <Button.Label>Bundle Checkout ({storeCarts.length} Stores · 1 Fee)</Button.Label>
        </Button>
      ) : null}
    </ScrollView>
  );
}
