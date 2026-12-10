import { ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Button } from 'heroui-native';
import { AppEmptyState, CartLineItem, PriceSummary } from '@org/ui-mobile';
import { useSession } from '../../../store/session';

const roundMoney = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;

export default function CustomerCartScreen() {
  const { cartItems, updateCartQuantity } = useSession();

  const subtotal = roundMoney(
    cartItems.reduce((sum, item) => sum + item.price * item.quantity, 0),
  );
  const deliveryFee = cartItems.length > 0 ? 25 : 0;
  const taxAmount = roundMoney(subtotal * 0.05);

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
    <ScrollView className="flex-1 bg-background" contentContainerClassName="gap-4 p-4 pb-8">
      <Text className="text-lg font-semibold text-foreground">Your Cart</Text>
      {cartItems.map((item) => (
        <CartLineItem
          key={item.id}
          item={{
            id: item.id,
            catalogItemId: item.id,
            name: item.name,
            unitPrice: item.price,
            quantity: item.quantity,
          }}
          onUpdateQuantity={(qty) => updateCartQuantity(item.id, qty)}
          onRemove={() => updateCartQuantity(item.id, 0)}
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
    </ScrollView>
  );
}
