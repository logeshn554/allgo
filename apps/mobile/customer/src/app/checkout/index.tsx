import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { ORDER_TYPES } from '@org/constants';
import { Button, Input } from 'heroui-native';
import {
  AddressPicker,
  BundlePromoBanner,
  AppEmptyState,
  PriceSummary,
  SegmentedControl,
  useToast,
} from '@org/ui-mobile';
import { mobileCustomerApi } from '../../lib/auth';
import { useSession } from '../../store/session';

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
  const { activeCart, clearCachedStoreCart, runWithStoreOrderLock } = useSession();
  const cartItems = activeCart?.items ?? [];
  const cartMerchantId = activeCart?.storeId ?? null;
  const [addresses, setAddresses] = useState<CustomerAddressSummary[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<CheckoutPaymentMethod>('online');
  const [offerCode, setOfferCode] = useState('');
  const [appliedOffer, setAppliedOffer] = useState<string | null>(null);
  const [quote, setQuote] = useState<OrderQuoteResponse | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [quoting, setQuoting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const quoteSeqRef = useRef(0);
  const lastQuoteSigRef = useRef<string | null>(null);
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

  const quoteSignature =
    selectedAddressId && cartMerchantId && cartItems.length > 0
      ? JSON.stringify({
          storeId: cartMerchantId,
          addressId: selectedAddressId,
          offerCode: appliedOffer ?? null,
          items: cartItems.map((i) => ({
            id: i.catalogItemId,
            variantId: i.variantId ?? null,
            quantity: i.quantity,
          })),
        })
      : null;

  const fetchQuote = useCallback(
    async (addressId: string, promo?: string, force = false) => {
      if (!cartMerchantId || cartItems.length === 0) {
        lastQuoteSigRef.current = null;
        setQuote(null);
        setQuoteError(null);
        return;
      }
      const sig = JSON.stringify({
        storeId: cartMerchantId,
        addressId,
        offerCode: promo?.trim() || null,
        items: cartItems.map((i) => ({
          id: i.catalogItemId,
          variantId: i.variantId ?? null,
          quantity: i.quantity,
        })),
      });
      if (!force && lastQuoteSigRef.current === sig) return;
      lastQuoteSigRef.current = sig;
      const reqId = ++quoteSeqRef.current;
      setQuoting(true);
      setQuoteError(null);
      try {
        const res = await mobileCustomerApi.request<OrderQuoteResponse>('/orders/quote', {
          method: 'POST',
          body: JSON.stringify({
            storeId: cartMerchantId,
            addressId,
            ...(promo?.trim() ? { offerCode: promo.trim() } : {}),
          }),
        });
        if (reqId !== quoteSeqRef.current) return;
        setQuote(res);
        setQuoteError(null);
        setAppliedOffer(res.appliedOfferCode);
        if (promo?.trim() && res.appliedOfferCode) {
          showToast({
            title: 'Promo applied',
            description: `Saved ₹${res.discountAmount.toFixed(2)} with ${res.appliedOfferCode}`,
            tone: 'success',
          });
        }
      } catch (err) {
        if (reqId !== quoteSeqRef.current) return;
        lastQuoteSigRef.current = null;
        if (promo?.trim()) {
          setAppliedOffer(null);
          showToast({
            title: 'Invalid offer code',
            description: err instanceof Error ? err.message : 'Unable to apply promo code',
            tone: 'warning',
          });
        } else {
          setQuote(null);
          setQuoteError(err instanceof Error ? err.message : 'Unable to calculate order quote');
        }
      } finally {
        if (reqId === quoteSeqRef.current) {
          setQuoting(false);
        }
      }
    },
    [cartItems, cartMerchantId, showToast],
  );

  useEffect(() => {
    if (selectedAddressId && cartMerchantId && cartItems.length > 0 && quoteSignature) {
      void fetchQuote(selectedAddressId, appliedOffer ?? undefined, false);
    }
  }, [
    selectedAddressId,
    cartMerchantId,
    cartItems.length,
    quoteSignature,
    fetchQuote,
    appliedOffer,
  ]);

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
                void fetchQuote(selectedAddressId, offerCode.trim(), true);
              }
            }}
          >
            <Button.Label>{quoting ? '...' : 'Apply'}</Button.Label>
          </Button>
        </View>
      </View>

      <BundlePromoBanner
        badgeLabel="GROCERY + FOOD MULTI-CHECKOUT • 1 FEE"
        title={
          derivedOrderType === ORDER_TYPES.GROCERY
            ? 'Add Restaurant Food in the Same Delivery'
            : 'Add Instamart Groceries in the Same Delivery'
        }
        description="Save your current cart and add 1–2 more nearby stores to check out together with one shared delivery fee."
        ctaLabel={submitting ? 'Opening Multi-Checkout...' : '+ Add Store & Multi-Checkout →'}
        onPress={() => {
          if (submitting || !cartMerchantId) return;
          showToast({
            title: 'Cart ready for Multi-Checkout',
            description: 'Add a 2nd store to unlock 1 shared delivery fee.',
            tone: 'success',
          });
          router.push('/bundle');
        }}
      />

      {quoting ? (
        <View className="flex-row items-center gap-2 rounded-2xl border border-border bg-surface p-4">
          <ActivityIndicator size="small" />
          <Text className="text-xs text-muted">Calculating authoritative quote...</Text>
        </View>
      ) : quoteError ? (
        <View className="gap-2 rounded-2xl border border-danger/40 bg-surface p-4">
          <Text className="text-xs text-danger">{quoteError}</Text>
          {selectedAddressId ? (
            <Button
              size="sm"
              variant="secondary"
              className="self-start rounded-full"
              onPress={() => void fetchQuote(selectedAddressId, appliedOffer ?? undefined, true)}
            >
              <Button.Label>Retry Quote</Button.Label>
            </Button>
          ) : null}
        </View>
      ) : quote ? (
        <PriceSummary
          summary={{
            subtotal: quote.subtotal,
            deliveryFee: quote.deliveryFee,
            taxAmount: quote.taxAmount,
            discountAmount: quote.discountAmount,
            totalAmount: quote.totalAmount,
          }}
        />
      ) : null}

      <Button
        isDisabled={submitting || quoting || !quote || !!quoteError || !selectedAddressId}
        onPress={async () => {
          if (!selectedAddressId || !cartMerchantId || !quote) return;
          setSubmitting(true);
          try {
            const promoToUse = appliedOffer || offerCode.trim() || undefined;
            const outcome = await runWithStoreOrderLock([cartMerchantId], async () => {
              const created = await mobileCustomerApi.request<
                | { order: { id: string; status?: string; totalAmount?: string } }
                | { id: string; status?: string; totalAmount?: string }
              >('/orders', {
                method: 'POST',
                body: JSON.stringify({
                  storeId: cartMerchantId,
                  addressId: selectedAddressId,
                  orderType: derivedOrderType,
                  paymentMethod,
                  expectedTotalAmount: quote.totalAmount,
                  ...(promoToUse ? { offerCode: promoToUse } : {}),
                  idempotencyKey: idempotencyKeyRef.current,
                }),
              });
              const createdOrderId = 'order' in created ? created.order.id : created.id;
              let finalStatus = 'order' in created ? created.order.status : created.status;
              const serverTotal =
                'order' in created ? created.order.totalAmount : created.totalAmount;

              if (finalStatus === 'payment_pending' && paymentMethod === 'online') {
                try {
                  const payRes = await mobileCustomerApi.request<{ status?: string }>(
                    `/orders/${createdOrderId}/payment/initiate`,
                    { method: 'POST' },
                  );
                  if (payRes.status === 'captured') {
                    finalStatus = 'confirmed';
                  }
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

              if (finalStatus === 'confirmed') {
                clearCachedStoreCart(cartMerchantId);
              }
              return { createdOrderId, finalStatus, serverTotal };
            });

            if (
              outcome.serverTotal &&
              Number.parseFloat(outcome.serverTotal) !== quote.totalAmount
            ) {
              showToast({
                title: 'Price updated at checkout',
                description: `Authoritative total: ₹${outcome.serverTotal}`,
                tone: 'warning',
              });
            } else if (outcome.finalStatus === 'confirmed') {
              showToast({ title: 'Order confirmed', tone: 'success' });
            } else {
              showToast({
                title: 'Order awaiting payment',
                description: 'Complete payment on the order screen to confirm.',
                tone: 'warning',
              });
            }
            router.replace(`/orders/${outcome.createdOrderId}`);
          } catch (err) {
            const apiErr = err as {
              statusCode?: number;
              details?: { code?: string; quote?: OrderQuoteResponse };
            };
            if (apiErr?.statusCode === 409 || apiErr?.details?.code === 'PRICE_CHANGED') {
              if (apiErr.details?.quote) {
                setQuote(apiErr.details.quote);
              } else if (selectedAddressId) {
                void fetchQuote(selectedAddressId, appliedOffer ?? undefined, true);
              }
              idempotencyKeyRef.current = `ord-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
              showToast({
                title: 'Price updated',
                description: 'Review the updated total and tap Place Order again to confirm.',
                tone: 'warning',
              });
              return;
            }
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
