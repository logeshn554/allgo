import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { ORDER_TYPES } from '@org/constants';
import { Button, Card, Input } from 'heroui-native';
import {
  AddressPicker,
  AppEmptyState,
  PriceSummary,
  SegmentedControl,
  useToast,
} from '@org/ui-mobile';
import { mobileCustomerApi } from '../../lib/auth';
import { useSession } from '../../store/session';

const roundMoney = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;

interface CustomerAddressSummary {
  id: string;
  label: string;
  addressLine1: string;
  city: string;
  latitude: number;
  longitude: number;
  isDefault: boolean;
}

interface OrderQuoteResponse {
  storeId: string;
  distanceKm: number;
  subtotal: number;
  deliveryFee: number;
  discountAmount: number;
  taxAmount: number;
  totalAmount: number;
  appliedOfferCode: string | null;
  currency: string;
}

type CheckoutPaymentMethod = 'online' | 'cod';

export default function CustomerCheckoutScreen() {
  const { showToast } = useToast();
  const { cartItems, cartMerchantId, clearCart } = useSession();
  const [addresses, setAddresses] = useState<CustomerAddressSummary[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<CheckoutPaymentMethod>('online');
  const [offerCode, setOfferCode] = useState('');
  const [appliedOffer, setAppliedOffer] = useState<string | null>(null);
  const [quote, setQuote] = useState<OrderQuoteResponse | null>(null);
  const [quoting, setQuoting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const idempotencyKeyRef = useRef<string>(
    `ord-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  );

  const derivedOrderType = cartItems[0]?.itemType ?? ORDER_TYPES.FOOD;

  useEffect(() => {
    void mobileCustomerApi
      .request<CustomerAddressSummary[]>('/customers/addresses')
      .then((list) => {
        setAddresses(list);
        const preferred = list.find((a) => a.isDefault) ?? list[0];
        if (preferred) setSelectedAddressId(preferred.id);
        return null;
      })
      .catch(() => {
        // ignore transient address fetch errors
      })
      .finally(() => setLoading(false));
  }, []);

  const fetchQuote = useCallback(
    async (addressId: string, promo?: string) => {
      if (!cartMerchantId || cartItems.length === 0) return;
      setQuoting(true);
      try {
        const res = await mobileCustomerApi.request<OrderQuoteResponse>('/orders/quote', {
          method: 'POST',
          body: JSON.stringify({
            storeId: cartMerchantId,
            addressId,
            ...(promo?.trim() ? { offerCode: promo.trim() } : {}),
            items: cartItems.map((item) => ({
              catalogItemId: item.id,
              quantity: item.quantity,
            })),
          }),
        });
        setQuote(res);
        setAppliedOffer(res.appliedOfferCode);
        if (promo?.trim() && res.appliedOfferCode) {
          showToast({
            title: 'Promo applied',
            description: `Saved ₹${res.discountAmount.toFixed(2)} with ${res.appliedOfferCode}`,
            tone: 'success',
          });
        }
      } catch (err) {
        if (promo?.trim()) {
          setAppliedOffer(null);
          showToast({
            title: 'Invalid offer code',
            description: err instanceof Error ? err.message : 'Unable to apply promo code',
            tone: 'warning',
          });
        }
      } finally {
        setQuoting(false);
      }
    },
    [cartItems, cartMerchantId, showToast],
  );

  useEffect(() => {
    if (selectedAddressId && cartMerchantId && cartItems.length > 0) {
      void fetchQuote(selectedAddressId, appliedOffer ?? undefined);
    }
  }, [selectedAddressId, cartMerchantId, cartItems.length, fetchQuote, appliedOffer]);

  const fallbackSubtotal = roundMoney(
    cartItems.reduce((sum, item) => sum + item.price * item.quantity, 0),
  );
  const subtotal = quote?.subtotal ?? fallbackSubtotal;
  const deliveryFee = quote?.deliveryFee ?? (cartItems.length > 0 ? 25 : 0);
  const discountAmount = quote?.discountAmount ?? 0;
  const taxAmount = quote?.taxAmount ?? roundMoney(Math.max(0, subtotal - discountAmount) * 0.05);
  const totalAmount =
    quote?.totalAmount ?? roundMoney(Math.max(0, subtotal - discountAmount) + deliveryFee + taxAmount);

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
          ]}
        />
      </View>

      <View className="gap-2">
        <Text className="text-lg font-semibold text-foreground">Offer Code</Text>
        <View className="flex-row items-center gap-2">
          <Input
            className="flex-1"
            value={offerCode}
            onChangeText={setOfferCode}
            placeholder="Enter promo code (optional)"
            autoCapitalize="characters"
          />
          <Button
            size="sm"
            variant="secondary"
            isDisabled={quoting || !selectedAddressId || !offerCode.trim()}
            onPress={() => {
              if (selectedAddressId) {
                void fetchQuote(selectedAddressId, offerCode.trim());
              }
            }}
          >
            <Button.Label>{quoting ? '...' : 'Apply'}</Button.Label>
          </Button>
        </View>
      </View>

      <Card className="rounded-3xl border border-accent/40 bg-surface p-4">
        <View className="gap-2">
          <Text className="text-xs font-bold uppercase tracking-wide text-accent">
            AllGo Grocery + Food Multi-Checkout
          </Text>
          <Text className="text-sm font-semibold text-foreground">
            {derivedOrderType === ORDER_TYPES.GROCERY
              ? 'Add Restaurant Food in the same delivery (1 shared fee)?'
              : 'Add Instamart Groceries in the same delivery (1 shared fee)?'}
          </Text>
          <Text className="text-xs text-muted">
            Combine 2–3 stores into one multi-stop checkout with a single AllGo delivery partner.
          </Text>
          <Button
            size="sm"
            variant="secondary"
            className="mt-1 rounded-full"
            isDisabled={submitting || !cartMerchantId}
            onPress={async () => {
              if (!cartMerchantId) return;
              setSubmitting(true);
              try {
                await mobileCustomerApi.request(`/cart/${cartMerchantId}`, { method: 'DELETE' }).catch(() => null);
                for (const item of cartItems) {
                  // oxlint-disable-next-line eslint/no-await-in-loop
                  await mobileCustomerApi.request('/cart/items', {
                    method: 'POST',
                    body: JSON.stringify({
                      storeId: cartMerchantId,
                      catalogItemId: item.id,
                      quantity: item.quantity,
                    }),
                  });
                }
                showToast({
                  title: 'Cart saved to Multi-Checkout',
                  description: 'Add a 2nd store to unlock 1 shared delivery fee.',
                  tone: 'success',
                });
                router.push('/bundle');
              } catch (err) {
                showToast({
                  title: 'Unable to sync cart',
                  description: err instanceof Error ? err.message : 'Please try again',
                  tone: 'danger',
                });
              } finally {
                setSubmitting(false);
              }
            }}
          >
            <Button.Label>+ Add Store &amp; Multi-Checkout →</Button.Label>
          </Button>
        </View>
      </Card>

      <PriceSummary
        summary={{
          subtotal,
          deliveryFee,
          taxAmount,
          discountAmount,
          totalAmount,
        }}
      />

      <Button
        isDisabled={submitting || !selectedAddressId}
        onPress={async () => {
          if (!selectedAddressId || !cartMerchantId) return;
          setSubmitting(true);
          try {
            // Clear any stale server cart items for this store before syncing current cart
            await mobileCustomerApi.request(`/cart/${cartMerchantId}`, { method: 'DELETE' });
            for (const item of cartItems) {
              // oxlint-disable-next-line eslint/no-await-in-loop
              await mobileCustomerApi.request('/cart/items', {
                method: 'POST',
                body: JSON.stringify({
                  storeId: cartMerchantId,
                  catalogItemId: item.id,
                  quantity: item.quantity,
                }),
              });
            }

            const promoToUse = appliedOffer || offerCode.trim() || undefined;
            const created = await mobileCustomerApi.request<
              { order: { id: string; status?: string } } | { id: string; status?: string }
            >('/orders', {
              method: 'POST',
              body: JSON.stringify({
                storeId: cartMerchantId,
                addressId: selectedAddressId,
                orderType: derivedOrderType,
                paymentMethod,
                ...(promoToUse ? { offerCode: promoToUse } : {}),
                idempotencyKey: idempotencyKeyRef.current,
              }),
            });
            const orderId = 'order' in created ? created.order.id : created.id;
            const createdStatus = 'order' in created ? created.order.status : created.status;
            if (createdStatus === 'payment_pending' && paymentMethod === 'online') {
              try {
                await mobileCustomerApi.request(`/orders/${orderId}/payment/initiate`, {
                  method: 'POST',
                });
              } catch (payErr) {
                showToast({
                  title: 'Payment pending',
                  description:
                    payErr instanceof Error
                      ? payErr.message
                      : 'Complete payment from your order screen.',
                  tone: 'warning',
                });
              }
            }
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
