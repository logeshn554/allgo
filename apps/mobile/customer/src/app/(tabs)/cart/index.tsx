import { ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Button } from 'heroui-native';
import { AppEmptyState, CartLineItem, PriceSummary } from '@org/ui-mobile';
import { useSession } from '../../../store/session';

export default function CustomerCartScreen() {
  const { cartItems, updateCartQuantity } = useSession();

  const subtotalPaise = cartItems.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0,
  );
  const deliveryFeePaise = cartItems.length > 0 ? 2500 : 0;

  if (cartItems.length === 0) {
    return (
      <View className="flex-1 justify-center bg-background p-4">
        <AppEmptyState
          title="Your cart is empty"
          description="Browse nearby stores to add items to your cart."
          actionLabel="Explore Stores"
          onAction={() => router.push('/(tabs)/home')}
        />
      </View>
    );
  }

  return (
    <ScrollView className="flex-1 bg-background" contentContainerClassName="gap-4 p-4 pb-8">
      <Text className="text-lg font-semibold text-foreground">Your Cart</Text>
      {cartItems.map((item) => (
        <CartLineItem
          key={item.id}
          item={{
            id: item.id,
            name: item.name,
            unitPricePaise: item.price,
            quantity: item.quantity,
          }}
          onChangeQuantity={(qty) => updateCartQuantity(item.id, qty)}
        />
      ))}

      <PriceSummary
        subtotalPaise={subtotalPaise}
        deliveryFeePaise={deliveryFeePaise}
        totalPaise={subtotalPaise + deliveryFeePaise}
      />

      <Button onPress={() => router.push('/checkout')}>
        <Button.Label>Proceed to Checkout</Button.Label>
      </Button>
    </ScrollView>
  );
}
