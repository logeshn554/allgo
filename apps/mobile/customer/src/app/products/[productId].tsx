import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Button } from 'heroui-native';
import {
  AppEmptyState,
  BrandHeader,
  CatalogItemCard,
  PriceSummary,
  useToast,
} from '@org/ui-mobile';
import { mobileCustomerApi } from '../../lib/auth';
import { useSession } from '../../store/session';

interface ProductDetailResponse {
  id: string;
  storeId: string;
  name: string;
  description?: string | null;
  itemType: string;
  basePrice: string | number;
  isAvailable: boolean;
  imageUrl?: string | null;
}

export default function ProductDetailsScreen() {
  const { productId } = useLocalSearchParams<{ productId: string }>();
  const { showToast } = useToast();
  const { cartItems, addToCart, updateCartQuantity } = useSession();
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
      .then(setItem)
      .catch((err) => {
        const message = err instanceof Error ? err.message : 'Unable to load product';
        setErrorMessage(message);
        showToast({ title: 'Product unavailable', description: message, tone: 'danger' });
      })
      .finally(() => setLoading(false));
  }, [productId, showToast]);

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

  const unitPrice = Number(item.basePrice) || 0;
  const qty = cartItems.find((c) => c.id === item.id)?.quantity ?? 0;
  const subtotal = cartItems.reduce((sum, c) => sum + c.price * c.quantity, 0);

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
          basePrice: unitPrice,
          isAvailable: item.isAvailable,
          imageUrl: item.imageUrl ?? undefined,
        }}
        quantityInCart={qty}
        onAdd={() => {
          const resolvedType =
            item.itemType === 'grocery' ||
            item.itemType === 'product' ||
            item.itemType === 'home_food'
              ? item.itemType
              : 'food';
          const ok = addToCart(
            { id: item.id, name: item.name, price: unitPrice, itemType: resolvedType },
            item.storeId,
          );
          if (!ok) {
            showToast({
              title: 'Different store in cart',
              description: 'Use Bundle Checkout to combine orders from multiple stores.',
              tone: 'warning',
            });
            return;
          }
          showToast({ title: 'Added to cart', description: item.name, tone: 'success' });
        }}
        onUpdateQuantity={(_id, q) => updateCartQuantity(item.id, q)}
      />

      {cartItems.length > 0 ? (
        <View className="gap-3">
          <PriceSummary
            summary={{
              subtotal,
              deliveryFee: 0,
              taxAmount: 0,
              discountAmount: 0,
              totalAmount: subtotal,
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
