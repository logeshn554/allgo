import { ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useCartState } from '@org/app-core';
import { CatalogItemCard, PriceSummary, useToast } from '@org/ui-mobile';
import { Button } from 'heroui-native/button';

export default function ProductDetailsScreen() {
  const { productId } = useLocalSearchParams<{ productId: string }>();
  const { showToast } = useToast();
  const { items, summary, addItem, updateQuantity } = useCartState();

  const item = {
    id: productId ?? 'featured',
    storeId: 'store-1',
    itemType: 'product',
    name: `Product ${productId ?? 'Featured'}`,
    description: 'Freshly sourced and delivered to your doorstep.',
    basePrice: 249,
    isAvailable: true,
  };

  const qty = items.find((c) => c.catalogItemId === item.id)?.quantity ?? 0;

  return (
    <ScrollView className="flex-1 bg-background" contentContainerClassName="gap-4 p-4 pb-8">
      <CatalogItemCard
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

      {items.length > 0 ? (
        <View className="gap-3">
          <PriceSummary summary={summary} currency="INR" />
          <Button onPress={() => router.push('/(tabs)/cart')}>Go to Cart</Button>
        </View>
      ) : null}
    </ScrollView>
  );
}
