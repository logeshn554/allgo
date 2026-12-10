import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { ORDER_TYPES } from '@org/constants';
import { Button } from 'heroui-native';
interface CustomerAddressSummary {
  id: string;
  label: string;
  addressLine1: string;
  city: string;
  latitude: number;
  longitude: number;
  isDefault: boolean;
}
import {
  AddressPicker,
  AppEmptyState,
  PriceSummary,
  SegmentedControl,
  useToast,
} from '@org/ui-mobile';
import { mobileCustomerApi } from '../../lib/auth';
import { useSession } from '../../store/session';

type CheckoutPaymentMethod = 'online' | 'cod' | 'wallet';

export default function CustomerCheckoutScreen() {
  const { showToast } = useToast();
  const { cartItems, cartMerchantId, clearCart } = useSession();
  const [addresses, setAddresses] = useState<CustomerAddressSummary[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<CheckoutPaymentMethod>('online');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const idempotencyKeyRef = useRef<string>(
    `ord-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  );
  const cartSyncedRef = useRef(false);

  const derivedOrderType = cartItems[0]?.itemType ?? ORDER_TYPES.FOOD;

  useEffect(() => {
    void mobileCustomerApi
      .request<CustomerAddressSummary[]>('/customers/addresses')
      .then((list) => {
        setAddresses(list);
        const preferred = list.find((a) => a.isDefault) ?? list[0];
        if (preferred) setSelectedAddressId(preferred.id);
      })
      .catch(() => {
        // ignore transient address fetch errors
      })
      .finally(() => setLoading(false));
  }, []);

  const subtotal = cartItems.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0,
  );
  const deliveryFee = cartItems.length > 0 ? 25 : 0;

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator size="large" />
      </View>
    );
  }

  if (cartItems.length === 0) {
    return (
      <View className="flex-1 justify-center bg-background p-4">
        <AppEmptyState
          title="Nothing to checkout"
          description="Add items to your cart before placing an order."
          action={
            <Button onPress={() => router.replace('/(tabs)/home')}>
              <Button.Label>Back to Home</Button.Label>
            </Button>
          }
        />
      </View>
    );
  }

  return (
    <ScrollView className="flex-1 bg-background" contentContainerClassName="gap-4 p-4 pb-8">
      <Text className="text-lg font-semibold text-foreground">Delivery Address</Text>
      <AddressPicker
        addresses={addresses}
        selectedId={selectedAddressId ?? undefined}
        onSelect={setSelectedAddressId}
        onAddNew={() => router.push('/addresses')}
      />

      <View className="gap-2">
        <Text className="text-lg font-semibold text-foreground">Payment Method</Text>
        <SegmentedControl
          value={paymentMethod}
          onChange={(v) => setPaymentMethod(v as CheckoutPaymentMethod)}
          options={[
            { value: 'online', label: 'Online' },
            { value: 'cod', label: 'Cash (COD)' },
            { value: 'wallet', label: 'Wallet' },
          ]}
        />
      </View>

      <PriceSummary
        summary={{
          subtotal,
          deliveryFee,
          taxAmount: 0,
          discountAmount: 0,
          totalAmount: subtotal + deliveryFee,
        }}
      />

      <Button
        isDisabled={submitting || !selectedAddressId}
        onPress={async () => {
          if (!selectedAddressId || !cartMerchantId) return;
          setSubmitting(true);
          try {
            // Sync local cart items once per checkout attempt (server addToCart is idempotent upsert)
            if (!cartSyncedRef.current) {
              for (const item of cartItems) {
                await mobileCustomerApi.request('/cart/items', {
                  method: 'POST',
                  body: JSON.stringify({
                    storeId: cartMerchantId,
                    catalogItemId: item.id,
                    quantity: item.quantity,
                  }),
                });
              }
              cartSyncedRef.current = true;
            }

            const created = await mobileCustomerApi.request<{ order: { id: string } } | { id: string }>('/orders', {
              method: 'POST',
              body: JSON.stringify({
                storeId: cartMerchantId,
                addressId: selectedAddressId,
                orderType: derivedOrderType,
                paymentMethod,
                idempotencyKey: idempotencyKeyRef.current,
              }),
            });
            const orderId = 'order' in created ? created.order.id : created.id;
            clearCart();
            showToast({ title: 'Order placed', tone: 'success' });
            router.replace(`/orders/${orderId}`);
          } catch (err) {
            showToast({
              title: 'Order failed',
              description: err instanceof Error ? err.message : 'Unable to place order',
              tone: 'danger',
            });
          } finally {
            setSubmitting(false);
          }
        }}
      >
        <Button.Label>{submitting ? 'Placing Order...' : 'Place Order'}</Button.Label>
      </Button>
    </ScrollView>
  );
}
