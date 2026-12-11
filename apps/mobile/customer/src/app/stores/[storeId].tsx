import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import type { CatalogItemSummary } from '@org/types';
import {
  AppEmptyState,
  CatalogItemCard,
  paiseToRupees,
  parseDecimalStringToPaise,
  useToast,
} from '@org/ui-mobile';
import { mobileCustomerApi } from '../../lib/auth';
import { normalizeCartOrderType } from '../../store/canonical-cart';
import { useSession } from '../../store/session';

export default function StoreDetailScreen() {
  const { storeId } = useLocalSearchParams<{ storeId: string }>();
  const { showToast } = useToast();
  const {
    cartsByStore,
    activeCartStoreId,
    setActiveCartStore,
    loadStoreCart,
    addItemToCart,
    updateLineQuantity,
    clearStoreCart,
  } = useSession();
  const [items, setItems] = useState<CatalogItemSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!storeId) return;
    setLoading(true);
    void Promise.all([
      mobileCustomerApi.request<CatalogItemSummary[]>(`/catalog/stores/${storeId}/items`),
      loadStoreCart(storeId).catch(() => null),
    ])
      .then(([catalog]) => setItems(catalog))
      .catch((err) => {
        showToast({
          title: 'Failed to load store',
          description: err instanceof Error ? err.message : 'Unable to load catalog',
          tone: 'danger',
        });
      })
      .finally(() => setLoading(false));
  }, [storeId, loadStoreCart, showToast]);

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator size="large" />
      </View>
    );
  }

  const storeCart = storeId ? cartsByStore[storeId] : undefined;
  const storeItems = storeCart?.items ?? [];

  async function performAdd(item: CatalogItemSummary) {
    if (!storeId) return;
    try {
      await addItemToCart({
        storeId,
        catalogItemId: item.id,
        name: item.name,
        itemType: normalizeCartOrderType(item.itemType) ?? 'food',
        delta: 1,
      });
    } catch (err) {
      showToast({
        title: 'Unable to update cart',
        description: err instanceof Error ? err.message : 'Please try again',
        tone: 'danger',
      });
    }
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
          const existingLine = storeItems.find(
            (c) => c.catalogItemId === item.id && c.variantId === null,
          );
          const qty = existingLine?.quantity ?? 0;
          const unitPricePaise = parseDecimalStringToPaise(item.basePrice);
          return (
            <CatalogItemCard
              key={item.id}
              item={{ ...item, basePrice: paiseToRupees(unitPricePaise) }}
              quantityInCart={qty}
              onAdd={() => {
                if (!storeId) return;
                const otherStoreId =
                  activeCartStoreId &&
                  activeCartStoreId !== storeId &&
                  (cartsByStore[activeCartStoreId]?.items.length ?? 0) > 0
                    ? activeCartStoreId
                    : null;

                if (otherStoreId && !storeCart) {
                  const otherName = cartsByStore[otherStoreId]?.storeName ?? 'another store';
                  Alert.alert(
                    'Cart from another store',
                    `You already have items from ${otherName}. Keep both for Multi-Store Bundle, or clear the previous cart?`,
                    [
                      { text: 'Cancel', style: 'cancel' },
                      {
                        text: 'Keep Both & Add',
                        onPress: () => {
                          setActiveCartStore(storeId);
                          void performAdd(item);
                        },
                      },
                      {
                        text: 'Clear Previous Cart',
                        style: 'destructive',
                        onPress: () => {
                          void clearStoreCart(otherStoreId)
                            .then(() => performAdd(item))
                            .catch((err) =>
                              showToast({
                                title: 'Unable to clear previous cart',
                                description:
                                  err instanceof Error ? err.message : 'Please try again',
                                tone: 'danger',
                              }),
                            );
                        },
                      },
                    ],
                  );
                  return;
                }

                void performAdd(item);
              }}
              onUpdateQuantity={(_itemId, nextQty) => {
                if (!storeId || !existingLine) return;
                void updateLineQuantity({
                  storeId,
                  lineItemId: existingLine.lineItemId,
                  quantity: nextQty,
                }).catch((err) => {
                  showToast({
                    title: 'Update failed',
                    description: err instanceof Error ? err.message : 'Unable to update quantity',
                    tone: 'danger',
                  });
                });
              }}
            />
          );
        })
      )}
      {storeItems.length > 0 ? (
        <Text
          onPress={() => router.push('/(tabs)/cart')}
          className="text-center text-sm font-semibold text-accent"
        >
          View Cart ({storeCart?.itemCount ?? 0} items) →
        </Text>
      ) : null}
    </ScrollView>
  );
}
