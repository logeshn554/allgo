import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import type { CatalogItemSummary } from '@org/types';
import { AppEmptyState, CatalogItemCard, useToast } from '@org/ui-mobile';
import { mobileCustomerApi } from '../../lib/auth';
import { useSession } from '../../store/session';

export default function StoreDetailScreen() {
  const { storeId } = useLocalSearchParams<{ storeId: string }>();
  const { showToast } = useToast();
  const { cartItems, addToCart, updateCartQuantity } = useSession();
  const [items, setItems] = useState<CatalogItemSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!storeId) return;
    setLoading(true);
    void mobileCustomerApi
      .request<CatalogItemSummary[]>(`/catalog/stores/${storeId}/items`)
      .then(setItems)
      .catch((err) => {
        showToast({
          title: 'Failed to load store',
          description: err instanceof Error ? err.message : 'Unable to load catalog',
          tone: 'danger',
        });
      })
      .finally(() => setLoading(false));
  }, [storeId, showToast]);

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator size="large" />
      </View>
    );
  }

  return (
    <ScrollView className="flex-1 bg-background" contentContainerClassName="gap-4 p-4 pb-8">
      <Text className="text-lg font-semibold text-foreground">Menu & Items</Text>
      {items.length === 0 ? (
        <AppEmptyState
          title="No items available"
          description="This store has no active items right now."
        />
      ) : (
        items.map((item) => {
          const qty = cartItems.find((c) => c.id === item.id)?.quantity ?? 0;
          const unitPrice = Number.parseFloat(item.basePrice) || 0;
          return (
            <CatalogItemCard
              key={item.id}
              item={{ ...item, basePrice: unitPrice }}
              quantityInCart={qty}
              onAdd={() => {
                const targetStoreId = storeId ?? '';
                if (targetStoreId) {
                  void mobileCustomerApi
                    .request('/cart/items', {
                      method: 'POST',
                      body: JSON.stringify({
                        storeId: targetStoreId,
                        catalogItemId: item.id,
                        quantity: qty + 1,
                      }),
                    })
                    .catch(() => undefined);
                }
                const ok = addToCart(
                  {
                    id: item.id,
                    name: item.name,
                    price: unitPrice,
                    itemType:
                      item.itemType === 'grocery' ||
                      item.itemType === 'product' ||
                      item.itemType === 'home_food'
                        ? item.itemType
                        : 'food',
                  },
                  targetStoreId,
                );
                if (!ok) {
                  showToast({
                    title: 'Saved to multi-store bundle cart',
                    description:
                      'Open Bundle Checkout from Home to combine items across stores in 1 delivery.',
                    tone: 'info',
                  });
                }
              }}
              onUpdateQuantity={(_itemId, nextQty) => {
                updateCartQuantity(item.id, nextQty);
                if (storeId && nextQty > 0) {
                  void mobileCustomerApi
                    .request('/cart/items', {
                      method: 'POST',
                      body: JSON.stringify({
                        storeId,
                        catalogItemId: item.id,
                        quantity: nextQty,
                      }),
                    })
                    .catch(() => undefined);
                }
              }}
            />
          );
        })
      )}
    </ScrollView>
  );
}
