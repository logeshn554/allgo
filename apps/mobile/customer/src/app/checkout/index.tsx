import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Button } from 'heroui-native';
import { AddressPicker, AppEmptyState, PriceSummary, useToast } from '@org/ui-mobile';
import { mobileCustomerApi } from '../../lib/auth';
import { useSession } from '../../store/session';

interface CustomerAddress {
  id: string;
  label: string;
  addressLine1: string;
  city: string;
  state: string;
  postalCode: string;
}

export default function CustomerCheckoutScreen() {
  const { showToast } = useToast();
  const { cartItems, cartMerchantId, clearCart } = useSession();
  const [addresses, setAddresses] = useState<CustomerAddress[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    void mobileCustomerApi
      .request<CustomerAddress[]>('/customers/addresses')
      .then((list) => {
        setAddresses(list);
        if (list[0]) setSelectedAddressId(list[0].id);
      })
      .catch(() => {
        // ignore transient address fetch errors
      })
      .finally(() => setLoading(false));
  }, []);

  const subtotalPaise = cartItems.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0,
  );
  const deliveryFeePaise = cartItems.length > 0 ? 2500 : 0;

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
          actionLabel="Back to Home"
          onAction={() => router.replace('/(tabs)/home')}
        />
      </View>
    );
  }

  return (
    <ScrollView className="flex-1 bg-background" contentContainerClassName="gap-4 p-4 pb-8">
      <Text className="text-lg font-semibold text-foreground">Delivery Address</Text>
      <AddressPicker
        addresses={addresses.map((a) => ({
          id: a.id,
          label: a.label,
          line1: `${a.addressLine1}, ${a.city}`,
        }))}
        selectedId={selectedAddressId ?? undefined}
        onSelect={setSelectedAddressId}
      />

      <PriceSummary
        subtotalPaise={subtotalPaise}
        deliveryFeePaise={deliveryFeePaise}
        totalPaise={subtotalPaise + deliveryFeePaise}
      />

      <Button
        isDisabled={submitting || !selectedAddressId}
        onPress={async () => {
          if (!selectedAddressId || !cartMerchantId) return;
          setSubmitting(true);
          try {
            const created = await mobileCustomerApi.request<{ id: string }>('/orders', {
              method: 'POST',
              body: JSON.stringify({
                merchantId: cartMerchantId,
                addressId: selectedAddressId,
                idempotencyKey: `ord-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
                items: cartItems.map((i) => ({
                  itemId: i.id,
                  quantity: i.quantity,
                })),
              }),
            });
            clearCart();
            showToast({ title: 'Order placed', tone: 'success' });
            router.replace(`/orders/${created.id}`);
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
