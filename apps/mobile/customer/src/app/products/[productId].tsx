import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Button } from 'heroui-native';
import {
  AppEmptyState,
  BrandHeader,
  CatalogItemCard,
  PriceSummary,
  paiseToRupees,
  parseDecimalStringToPaise,
  useToast,
} from '@org/ui-mobile';
import { mobileCustomerApi } from '../../lib/auth';
import { normalizeCartOrderType } from '../../store/canonical-cart';
import { useSession } from '../../store/session';

interface ProductDetailResponse {
  id: string;
  storeId: string;
  name: string;
  description?: string | null;
  itemType: string;
  basePrice: string;
  isAvailable: boolean;
  quantityOnHand?: number | null;
  imageUrl?: string | null;
}

export default function ProductDetailsScreen() {
  const { productId } = useLocalSearchParams<{ productId: string }>();
  const { showToast } = useToast();
  const {
    cartsByStore,
    activeCartStoreId,
    loadStoreCart,
    setActiveCartStore,
    addItemToCart,
    updateLineQuantity,
    clearStoreCart,
  } = useSession();
  const [item, setItem] = useState<ProductDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!productId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMessage(null);
    void mobileCustomerApi
      .request<ProductDetailResponse>(`/catalog/items/${productId}`)
      .then((loaded) => {
        setItem(loaded);
        return loadStoreCart(loaded.storeId).catch(() => null);
      })
      .catch((err) => {
        const message = err instanceof Error ? err.message : 'Unable to load product';
        setErrorMessage(message);
        showToast({ title: 'Product unavailable', description: message, tone: 'danger' });
      })
      .finally(() => setLoading(false));
  }, [productId, loadStoreCart, showToast]);

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator size="large" />
      </View>
    );
  }

  if (!item || errorMessage) {
    return (
      <View className="flex-1 justify-center bg-background p-4">
        <AppEmptyState
          title="Product not found"
          description={errorMessage ?? 'This item is no longer available in the catalog.'}
          action={
            <Button className="rounded-full" onPress={() => router.back()}>
              <Button.Label>Go Back</Button.Label>
            </Button>
          }
        />
      </View>
    );
  }

  const unitPricePaise = parseDecimalStringToPaise(item.basePrice);
  const storeCart = cartsByStore[item.storeId];
  const existingLine = storeCart?.items.find(
    (c) => c.catalogItemId === item.id && c.variantId === null,
  );
  const qty = existingLine?.quantity ?? 0;
  const subtotalPaise = storeCart?.subtotalPaise ?? 0;
  const isOrderable =
    item.isAvailable &&
    (item.quantityOnHand === null || item.quantityOnHand === undefined || item.quantityOnHand > 0);

  async function performAdd(product: ProductDetailResponse) {
    try {
      await addItemToCart({
        storeId: product.storeId,
        catalogItemId: product.id,
        name: product.name,
        itemType: normalizeCartOrderType(product.itemType) ?? 'food',
        delta: 1,
      });
      showToast({ title: 'Added to cart', description: product.name, tone: 'success' });
    } catch (err) {
      showToast({
        title: 'Failed to add item',
        description: err instanceof Error ? err.message : 'Unable to update cart',
        tone: 'danger',
      });
    }
  }

  return (
    <ScrollView className="flex-1 bg-background" contentContainerClassName="gap-4 p-4 pb-8">
      <BrandHeader subtitle="PRODUCT DETAILS" />

      <CatalogItemCard
        item={{
          id: item.id,
          storeId: item.storeId,
          itemType: item.itemType,
          name: item.name,
          description: item.description ?? undefined,
          basePrice: paiseToRupees(unitPricePaise),
          isAvailable: isOrderable,
          imageUrl: item.imageUrl ?? undefined,
        }}
        quantityInCart={qty}
        onAdd={() => {
          if (!isOrderable) {
            showToast({ title: 'Item currently out of stock', tone: 'warning' });
            return;
          }
          const otherStoreId =
            activeCartStoreId &&
            activeCartStoreId !== item.storeId &&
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
                    setActiveCartStore(item.storeId);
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
                          description: err instanceof Error ? err.message : 'Please try again',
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
        onUpdateQuantity={(_id, q) => {
          if (!existingLine) return;
          void updateLineQuantity({
            storeId: item.storeId,
            lineItemId: existingLine.lineItemId,
            quantity: q,
          }).catch((err) => {
            showToast({
              title: 'Update failed',
              description: err instanceof Error ? err.message : 'Unable to update quantity',
              tone: 'danger',
            });
          });
        }}
      />

      {(storeCart?.items.length ?? 0) > 0 ? (
        <View className="gap-3">
          <PriceSummary
            summary={{
              subtotal: paiseToRupees(subtotalPaise),
              deliveryFee: 0,
              taxAmount: 0,
              discountAmount: 0,
              totalAmount: paiseToRupees(subtotalPaise),
            }}
            currency="INR"
          />
          <Button className="rounded-full" onPress={() => router.push('/(tabs)/cart')}>
            <Button.Label>Go to Cart</Button.Label>
          </Button>
        </View>
      ) : null}
    </ScrollView>
  );
}
