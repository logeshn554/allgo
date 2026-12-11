import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Button, Card } from 'heroui-native';
import type { NearbyStoreResult } from '@org/types';
import {
  AddressPicker,
  AppEmptyState,
  BrandHeader,
  BundleDeliveryCard,
  SegmentedControl,
  detectCurrentLocation,
  isValidGeoPoint,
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

interface ActiveStoreCartSummary {
  cartId: string;
  storeId: string;
  storeName: string;
  itemCount: number;
  subtotal: number;
}

interface BundleOrderQuoteResponse {
  currency: string;
  routeDistanceKm: number;
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  deliveryFee: number;
  extraStopCount: number;
  extraStopSurcharge: number;
  totalAmount: number;
  appliedOfferCode: string | null;
  offerSupported: boolean;
  quotedAt: string;
  orderedStops: Array<{
    storeId: string;
    storeName: string;
    orderType: string;
    stopSequence: number;
  }>;
  stores: Array<{
    storeId: string;
    storeName: string;
    orderType: string;
    subtotal: number;
    deliveryFee: number;
    taxAmount: number;
    discountAmount: number;
    totalAmount: number;
    itemCount: number;
  }>;
}

export default function CustomerBundleCheckoutScreen() {
  const { showToast } = useToast();
  const { identity, clearCachedStoreCart, runWithStoreOrderLock } = useSession();
  const [stores, setStores] = useState<NearbyStoreResult[]>([]);
  const [activeCarts, setActiveCarts] = useState<ActiveStoreCartSummary[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [addresses, setAddresses] = useState<CustomerAddressSummary[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<'online' | 'cod'>('online');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [quoting, setQuoting] = useState(false);
  const [quote, setQuote] = useState<BundleOrderQuoteResponse | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const quoteSeqRef = useRef(0);
  const lastQuoteSigRef = useRef<string | null>(null);
  const bundleKeyRef = useRef(`bnd-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);

  const rawLat = identity?.customerProfile?.defaultLatitude;
  const rawLon = identity?.customerProfile?.defaultLongitude;

  const loadBundleData = useCallback(async () => {
    const [addressList, cartList] = await Promise.all([
      mobileCustomerApi.request<CustomerAddressSummary[]>('/customers/addresses').catch(() => []),
      mobileCustomerApi.request<ActiveStoreCartSummary[]>('/cart/mine').catch(() => []),
    ]);
    setAddresses(addressList);
    setActiveCarts(cartList);
    setSelectedIds((prev) => (prev.length > 0 ? prev : cartList.slice(0, 3).map((c) => c.storeId)));
    const preferred = addressList.find((a) => a.isDefault) ?? addressList[0];
    if (preferred) setSelectedAddressId((prev) => prev ?? preferred.id);

    let lat: number | null = isValidGeoPoint(rawLat, rawLon) ? (rawLat as number) : null;
    let lon: number | null = isValidGeoPoint(rawLat, rawLon) ? (rawLon as number) : null;

    if (
      (lat === null || lon === null) &&
      preferred &&
      isValidGeoPoint(preferred.latitude, preferred.longitude)
    ) {
      lat = preferred.latitude;
      lon = preferred.longitude;
    }
    if (lat === null || lon === null) {
      const detected = await detectCurrentLocation();
      if (detected) {
        lat = detected.latitude;
        lon = detected.longitude;
      }
    }

    if (lat !== null && lon !== null) {
      const storeList = await mobileCustomerApi
        .request<NearbyStoreResult[]>(`/discovery/nearby?latitude=${lat}&longitude=${lon}`)
        .catch(() => []);
      setStores(storeList);
    }
  }, [rawLat, rawLon]);

  useEffect(() => {
    setLoading(true);
    void loadBundleData().finally(() => setLoading(false));
  }, [loadBundleData]);

  const cartByStore = new Map(activeCarts.map((c) => [c.storeId, c]));

  const toggleStore = (storeId: string) => {
    if (!cartByStore.has(storeId)) {
      router.push(`/stores/${storeId}`);
      return;
    }
    setSelectedIds((prev) => {
      if (prev.includes(storeId)) return prev.filter((id) => id !== storeId);
      if (prev.length >= 3) {
        showToast({
          title: 'Max 3 stores per bundle',
          description: 'Select 2 or 3 stores for a single-driver bundle delivery.',
          tone: 'warning',
        });
        return prev;
      }
      return [...prev, storeId];
    });
  };

  const selectedStores = stores.filter(
    (s) => selectedIds.includes(s.storeId) && cartByStore.has(s.storeId),
  );
  // Grocery/retail picked up first, hot food last
  const orderedStops = [...selectedStores]
    // oxlint-disable-next-line unicorn/no-array-sort
    .sort((a, b) => {
      const aFood = a.businessType === 'restaurant' || a.businessType === 'home_kitchen' ? 2 : 1;
      const bFood = b.businessType === 'restaurant' || b.businessType === 'home_kitchen' ? 2 : 1;
      return aFood - bFood;
    })
    .map((store, idx) => ({
      id: store.storeId,
      stopSequence: idx + 1,
      storeName: store.storeName,
      orderType:
        store.businessType === 'restaurant' || store.businessType === 'home_kitchen'
          ? 'food'
          : 'grocery',
      status: 'pending' as const,
      distanceLabel:
        store.distanceKm !== null && store.distanceKm !== undefined
          ? `${store.distanceKm.toFixed(1)} km`
          : undefined,
    }));

  const quotePayloadStores = orderedStops.map((s) => ({
    storeId: s.id,
    orderType: (s.orderType === 'food' ? 'food' : 'grocery') as 'food' | 'grocery',
  }));
  const quoteSignature =
    selectedAddressId && quotePayloadStores.length >= 2
      ? JSON.stringify({
          addressId: selectedAddressId,
          stores: quotePayloadStores.map((s) => ({
            ...s,
            subtotal: cartByStore.get(s.storeId)?.subtotal ?? 0,
            itemCount: cartByStore.get(s.storeId)?.itemCount ?? 0,
          })),
        })
      : null;

  const fetchBundleQuote = useCallback(
    async (force = false) => {
      if (!selectedAddressId || quotePayloadStores.length < 2) {
        lastQuoteSigRef.current = null;
        setQuote(null);
        setQuoteError(null);
        return;
      }
      if (!force && quoteSignature && lastQuoteSigRef.current === quoteSignature) {
        return;
      }
      lastQuoteSigRef.current = quoteSignature;
      const reqId = ++quoteSeqRef.current;
      setQuoting(true);
      setQuoteError(null);
      try {
        const res = await mobileCustomerApi.request<BundleOrderQuoteResponse>(
          '/orders/bundle/quote',
          {
            method: 'POST',
            body: JSON.stringify({
              addressId: selectedAddressId,
              stores: quotePayloadStores,
            }),
          },
        );
        if (reqId === quoteSeqRef.current) {
          setQuote(res);
          setQuoteError(null);
        }
      } catch (err) {
        if (reqId === quoteSeqRef.current) {
          lastQuoteSigRef.current = null;
          setQuote(null);
          setQuoteError(
            err instanceof Error ? err.message : 'Unable to calculate bundle quote right now.',
          );
        }
      } finally {
        if (reqId === quoteSeqRef.current) {
          setQuoting(false);
        }
      }
    },
    [quotePayloadStores, quoteSignature, selectedAddressId],
  );

  useEffect(() => {
    void fetchBundleQuote(false);
  }, [fetchBundleQuote]);

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator size="large" />
      </View>
    );
  }

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerClassName="gap-4 p-4 pb-10"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={async () => {
            setRefreshing(true);
            await loadBundleData();
            setRefreshing(false);
          }}
        />
      }
    >
      <BrandHeader subtitle="BUNDLE FOOD + GROCERIES • 1 DELIVERY FEE" />

      <Text className="text-base font-bold text-foreground">
        Select 2–3 Stores with Active Carts ({activeCarts.length} ready)
      </Text>
      {stores.length === 0 ? (
        <AppEmptyState
          title="No nearby stores found"
          description="Add items to carts from 2 or more stores to bundle them into one delivery."
        />
      ) : (
        <View className="gap-2">
          {stores.map((store) => {
            const cartInfo = cartByStore.get(store.storeId);
            const active = selectedIds.includes(store.storeId) && Boolean(cartInfo);
            return (
              <Card
                key={store.storeId}
                className={`rounded-2xl border p-3 ${
                  active ? 'border-accent bg-surface-secondary' : 'border-border bg-surface'
                }`}
              >
                <View className="flex-row items-center justify-between gap-3">
                  <View className="flex-1">
                    <Text className="text-sm font-bold text-foreground">{store.storeName}</Text>
                    <Text className="text-xs text-muted">
                      {cartInfo
                        ? `${cartInfo.itemCount} items • ₹${cartInfo.subtotal.toFixed(2)}`
                        : `${store.businessType.replace('_', ' ').toUpperCase()} • Tap to add items`}
                    </Text>
                  </View>
                  <Button
                    size="sm"
                    variant={active ? 'primary' : 'secondary'}
                    className="rounded-full"
                    onPress={() => toggleStore(store.storeId)}
                  >
                    <Button.Label>
                      {active ? 'Selected' : cartInfo ? 'Include' : 'Add Items'}
                    </Button.Label>
                  </Button>
                </View>
              </Card>
            );
          })}
        </View>
      )}

      {orderedStops.length >= 2 ? (
        <BundleDeliveryCard
          title="Smart Pickup Sequence (Groceries First, Hot Food Last)"
          summaryText={`${orderedStops.length} Stops • 1 Partner`}
          stops={orderedStops}
          dropoffAddress={
            addresses.find((a) => a.id === selectedAddressId)?.addressLine1 ??
            'Select address below'
          }
        />
      ) : null}

      <View className="gap-2">
        <Text className="text-base font-bold text-foreground">Payment Method</Text>
        <SegmentedControl
          value={paymentMethod}
          onChange={(v) => setPaymentMethod(v as 'online' | 'cod')}
          options={[
            { value: 'online', label: 'Online' },
            { value: 'cod', label: 'Cash (COD)' },
          ]}
        />
      </View>

      <Text className="text-base font-bold text-foreground">Delivery Address</Text>
      <AddressPicker
        addresses={addresses}
        selectedId={selectedAddressId ?? undefined}
        onSelect={setSelectedAddressId}
        onAddNew={() => router.push('/addresses')}
      />

      {orderedStops.length >= 2 && selectedAddressId ? (
        <Card className="gap-2 rounded-2xl border border-border bg-surface p-4">
          <Text className="text-base font-bold text-foreground">Bundle Price Breakdown</Text>
          {quoting ? (
            <View className="flex-row items-center gap-2 py-2">
              <ActivityIndicator size="small" />
              <Text className="text-xs text-muted">Calculating authoritative quote...</Text>
            </View>
          ) : quoteError ? (
            <View className="gap-2 py-1">
              <Text className="text-xs text-danger">{quoteError}</Text>
              <Button
                size="sm"
                variant="secondary"
                className="self-start rounded-full"
                onPress={() => void fetchBundleQuote(true)}
              >
                <Button.Label>Retry Quote</Button.Label>
              </Button>
            </View>
          ) : quote ? (
            <View className="gap-2">
              {quote.stores.map((s) => (
                <View key={s.storeId} className="flex-row items-center justify-between">
                  <Text className="text-xs text-muted">
                    {s.storeName} ({s.itemCount} items)
                  </Text>
                  <Text className="text-xs font-medium text-foreground">
                    ₹{s.subtotal.toFixed(2)}
                  </Text>
                </View>
              ))}
              <View className="my-1 h-px bg-border" />
              <View className="flex-row items-center justify-between">
                <Text className="text-sm text-muted">Items Subtotal</Text>
                <Text className="text-sm font-medium text-foreground">
                  ₹{quote.subtotal.toFixed(2)}
                </Text>
              </View>
              <View className="flex-row items-center justify-between">
                <Text className="text-sm text-muted">
                  Bundle Delivery ({quote.routeDistanceKm.toFixed(1)} km
                  {quote.extraStopCount > 0
                    ? `, incl. ₹${quote.extraStopSurcharge.toFixed(0)} multi-stop fee`
                    : ''}
                  )
                </Text>
                <Text className="text-sm font-medium text-foreground">
                  ₹{quote.deliveryFee.toFixed(2)}
                </Text>
              </View>
              <View className="flex-row items-center justify-between">
                <Text className="text-sm text-muted">Tax (5%)</Text>
                <Text className="text-sm font-medium text-foreground">
                  ₹{quote.taxAmount.toFixed(2)}
                </Text>
              </View>
              {quote.discountAmount > 0 ? (
                <View className="flex-row items-center justify-between">
                  <Text className="text-sm text-success">Discount</Text>
                  <Text className="text-sm font-medium text-success">
                    -₹{quote.discountAmount.toFixed(2)}
                  </Text>
                </View>
              ) : null}
              <View className="my-1 h-px bg-border" />
              <View className="flex-row items-center justify-between">
                <Text className="text-base font-bold text-foreground">Total Payable</Text>
                <Text className="text-base font-bold text-foreground">
                  ₹{quote.totalAmount.toFixed(2)}
                </Text>
              </View>
            </View>
          ) : null}
        </Card>
      ) : null}

      <Button
        className="rounded-full"
        isDisabled={
          submitting ||
          quoting ||
          !quote ||
          !!quoteError ||
          orderedStops.length < 2 ||
          !selectedAddressId
        }
        onPress={async () => {
          if (!selectedAddressId || orderedStops.length < 2 || !quote) return;
          setSubmitting(true);
          try {
            const finalStatus = await runWithStoreOrderLock(
              orderedStops.map((s) => s.id),
              async () => {
                const res = await mobileCustomerApi.request<{
                  bundle?: { status?: string };
                  orders?: Array<{ id: string; status?: string }>;
                }>('/orders/bundle', {
                  method: 'POST',
                  body: JSON.stringify({
                    stores: orderedStops.map((s) => ({
                      storeId: s.id,
                      orderType: s.orderType === 'food' ? 'food' : 'grocery',
                    })),
                    addressId: selectedAddressId,
                    paymentMethod,
                    expectedTotalAmount: quote.totalAmount,
                    idempotencyKey: bundleKeyRef.current,
                  }),
                });
                bundleKeyRef.current = `bnd-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
                const status =
                  res.bundle?.status ?? (paymentMethod === 'cod' ? 'confirmed' : 'payment_pending');
                if (status === 'confirmed') {
                  for (const s of orderedStops) {
                    clearCachedStoreCart(s.id);
                  }
                }
                return status;
              },
            );
            if (finalStatus === 'confirmed') {
              showToast({
                title: 'Bundle order confirmed',
                description: 'One partner will pick up all selected stores in sequence.',
                tone: 'success',
              });
            } else {
              showToast({
                title: 'Bundle awaiting payment',
                description: 'Complete payment from your orders screen to confirm.',
                tone: 'warning',
              });
            }
            router.replace('/(tabs)/explore');
          } catch (err) {
            const apiErr = err as {
              statusCode?: number;
              details?: { code?: string; quote?: BundleOrderQuoteResponse };
            };
            if (apiErr?.statusCode === 409 || apiErr?.details?.code === 'PRICE_CHANGED') {
              if (apiErr.details?.quote) {
                setQuote(apiErr.details.quote);
              } else {
                void fetchBundleQuote(true);
              }
              bundleKeyRef.current = `bnd-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
              showToast({
                title: 'Bundle price updated',
                description: 'Review the updated total and tap Place Bundle again to confirm.',
                tone: 'warning',
              });
              return;
            }
            showToast({
              title: 'Bundle checkout failed',
              description:
                err instanceof Error
                  ? err.message
                  : 'Ensure each selected store has items in your cart.',
              tone: 'danger',
            });
          } finally {
            setSubmitting(false);
          }
        }}
      >
        <Button.Label>
          {submitting ? 'Placing Bundle...' : 'Place Single-Driver Bundle Order'}
        </Button.Label>
      </Button>
    </ScrollView>
  );
}
