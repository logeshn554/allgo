'use client';

import { useCallback, useEffect, useState } from 'react';
import { Button, Card, Chip } from '@heroui/react';
import { AppButton, AppInput, AppSelect, appToast } from '@org/ui-web';
import { formatCurrency } from '@org/utils';
import { customerApi } from '../../../lib/auth';

interface NearbyStoreSummary {
  id: string;
  name: string;
  businessType: string;
  city: string;
  distanceKm: number;
}

interface CatalogItemRow {
  id: string;
  name: string;
  description?: string | null;
  price: string;
  currency: string;
  itemType?: string;
}

interface StoreCartGroup {
  cartId: string;
  storeId: string;
  storeName: string;
  itemCount: number;
  subtotal: string;
  items: Array<{
    id: string;
    catalogItemId: string;
    quantity: number;
    unitPrice: string;
    itemName: string;
    itemType: string;
  }>;
}

interface AddressOption {
  id: string;
  label: string;
  addressLine1: string;
  city: string;
}

function inferOrderType(businessType: string | undefined, itemType: string | undefined): 'food' | 'grocery' | 'product' | 'home_food' {
  if (itemType === 'grocery' || businessType === 'independent_store') return 'grocery';
  if (itemType === 'home_food' || businessType === 'home_kitchen') return 'home_food';
  if (itemType === 'product' || businessType === 'brand') return 'product';
  return 'food';
}

export function SmartBundlePanel({
  nearbyStores,
  addresses,
  onBundleCreated,
}: {
  nearbyStores: NearbyStoreSummary[];
  addresses: AddressOption[];
  onBundleCreated: () => Promise<void>;
}) {
  const [carts, setCarts] = useState<StoreCartGroup[]>([]);
  const [loadingCarts, setLoadingCarts] = useState(true);
  const [selectedStore, setSelectedStore] = useState<NearbyStoreSummary | null>(null);
  const [storeItems, setStoreItems] = useState<CatalogItemRow[]>([]);
  const [loadingItems, setLoadingItems] = useState(false);
  const [addingItemId, setAddingItemId] = useState<string | null>(null);
  const [selectedAddressId, setSelectedAddressId] = useState<string>(addresses[0]?.id ?? '');
  const [paymentMethod, setPaymentMethod] = useState<'online' | 'cod' | 'wallet'>('online');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!selectedAddressId && addresses[0]?.id) {
      setSelectedAddressId(addresses[0].id);
    }
  }, [addresses, selectedAddressId]);

  const loadCarts = useCallback(async () => {
    try {
      const list = await customerApi.get<StoreCartGroup[]>('/cart/mine');
      setCarts(Array.isArray(list) ? list : []);
    } catch (err) {
      appToast.danger('Cart sync failed', err instanceof Error ? err.message : 'Unable to load bundle carts');
    } finally {
      setLoadingCarts(false);
    }
  }, []);

  useEffect(() => {
    void loadCarts();
  }, [loadCarts]);

  const openStoreCatalog = async (store: NearbyStoreSummary) => {
    setSelectedStore(store);
    setLoadingItems(true);
    try {
      const items = await customerApi.get<CatalogItemRow[]>(`/catalog/stores/${store.id}/items`);
      setStoreItems(Array.isArray(items) ? items : []);
    } catch (err) {
      appToast.danger('Menu unavailable', err instanceof Error ? err.message : 'Unable to load store items');
      setStoreItems([]);
    } finally {
      setLoadingItems(false);
    }
  };

  const handleAddToBundle = async (storeId: string, itemId: string) => {
    setAddingItemId(itemId);
    try {
      await customerApi.post('/cart/items', {
        storeId,
        catalogItemId: itemId,
        quantity: 1,
      });
      appToast.success('Added to bundle', 'Item added to your multi-store combo cart.');
      await loadCarts();
    } catch (err) {
      appToast.danger('Add failed', err instanceof Error ? err.message : 'Unable to add item');
    } finally {
      setAddingItemId(null);
    }
  };

  const handleClearStoreCart = async (storeId: string) => {
    try {
      await customerApi.delete(`/cart/${storeId}`);
      await loadCarts();
    } catch (err) {
      appToast.danger('Remove failed', err instanceof Error ? err.message : 'Unable to clear store cart');
    }
  };

  const bundleEligible = carts.length >= 2 && carts.length <= 3;
  const combinedSubtotal = carts.reduce((sum, c) => sum + Number(c.subtotal || 0), 0);

  const handleCheckoutBundle = async () => {
    if (!bundleEligible) {
      appToast.warning('Add 2–3 stores', 'Add items from at least 2 different stores (up to 3) to unlock a single delivery fee.');
      return;
    }
    const addressId = selectedAddressId || addresses[0]?.id;
    if (!addressId) {
      appToast.warning('Delivery address required', 'Save a delivery address first in the Addresses tab.');
      return;
    }

    setSubmitting(true);
    try {
      const storesPayload = carts.slice(0, 3).map((cart) => {
        const matched = nearbyStores.find((s) => s.id === cart.storeId);
        return {
          storeId: cart.storeId,
          orderType: inferOrderType(matched?.businessType, cart.items[0]?.itemType),
        };
      });

      await customerApi.post('/orders/bundle', {
        stores: storesPayload,
        addressId,
        paymentMethod,
        notes: notes.trim() || undefined,
        idempotencyKey: `bundle-web-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
      });

      appToast.success('Combo Bundle Placed!', 'One AllGo partner will pick up from all stores in a single route.');
      setNotes('');
      await loadCarts();
      await onBundleCreated();
    } catch (err) {
      appToast.danger('Bundle checkout failed', err instanceof Error ? err.message : 'Unable to place bundle order');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* AI Studio Hero Banner */}
      <div className="relative overflow-hidden rounded-3xl border border-accent/30 bg-surface shadow-surface">
        <div className="grid gap-6 md:grid-cols-12">
          <div className="flex flex-col justify-center gap-3 p-6 md:col-span-7">
            <div className="flex flex-wrap items-center gap-2">
              <Chip size="sm" color="accent" variant="soft">
                AllGo Innovation
              </Chip>
              <Chip size="sm" color="success" variant="soft">
                1 Partner · 1 Delivery Fee
              </Chip>
            </div>
            <h2 className="text-2xl font-bold tracking-tight text-foreground">
              Food + Grocery Smart Bundle
            </h2>
            <p className="text-sm text-muted">
              Combine dinner from your favorite restaurant with fresh groceries or home-cooked meals
              from 2–3 nearby stores. One AllGo partner completes the multi-stop pickup in a single trip.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1 text-xs font-medium text-foreground">
              <span className="rounded-full bg-surface-secondary px-3 py-1">
                {carts.length}/3 Stores in Bundle
              </span>
              <span className="rounded-full bg-surface-secondary px-3 py-1">
                {bundleEligible ? 'Single Delivery Fee Unlocked' : 'Add 2+ stores to unlock'}
              </span>
            </div>
          </div>
          <div className="relative min-h-[180px] md:col-span-5">
            <img
              src="/images/innovation-bundle-ride.jpg"
              alt="AllGo Food and Grocery Smart Bundle"
              className="h-full w-full object-cover"
            />
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Store Picker & Live Catalog */}
        <div className="space-y-4 lg:col-span-7">
          <Card className="border border-border bg-surface">
            <Card.Header>
              <Card.Title>1. Pick 2–3 Stores to Bundle</Card.Title>
              <Card.Description>
                Mix restaurants, grocery stores, and home kitchens near you.
              </Card.Description>
            </Card.Header>
            <Card.Content className="space-y-3">
              {nearbyStores.length === 0 ? (
                <p className="text-sm text-muted">No nearby stores found for your current location.</p>
              ) : (
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {nearbyStores.slice(0, 12).map((store) => {
                    const inBundle = carts.find((c) => c.storeId === store.id);
                    const isSelected = selectedStore?.id === store.id;
                    return (
                      <button
                        key={store.id}
                        type="button"
                        onClick={() => void openStoreCatalog(store)}
                        className={`flex flex-col items-start gap-1 rounded-2xl border p-3.5 text-left transition ${
                          isSelected
                            ? 'border-accent bg-accent/10'
                            : 'border-border bg-background hover:border-accent/50'
                        }`}
                      >
                        <div className="flex w-full items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-foreground">{store.name}</span>
                          {inBundle ? (
                            <Chip size="sm" color="success" variant="soft">
                              {inBundle.itemCount} in cart
                            </Chip>
                          ) : null}
                        </div>
                        <span className="text-xs capitalize text-muted">
                          {store.businessType.replace(/_/g, ' ')} · {store.distanceKm.toFixed(1)} km
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </Card.Content>
          </Card>

          {selectedStore ? (
            <Card className="border border-accent/30 bg-surface">
              <Card.Header>
                <Card.Title>{selectedStore.name} — Quick Add</Card.Title>
                <Card.Description>
                  Tap + Add to include items in your combined bundle cart.
                </Card.Description>
              </Card.Header>
              <Card.Content>
                {loadingItems ? (
                  <p className="text-sm text-muted">Loading catalog...</p>
                ) : storeItems.length === 0 ? (
                  <p className="text-sm text-muted">No active items available in this store.</p>
                ) : (
                  <div className="divide-y divide-separator">
                    {storeItems.slice(0, 10).map((item) => (
                      <div key={item.id} className="flex items-center justify-between gap-3 py-2.5">
                        <div>
                          <p className="text-sm font-medium text-foreground">{item.name}</p>
                          <p className="text-xs text-muted">
                            {formatCurrency(item.price, item.currency || 'INR')}
                          </p>
                        </div>
                        <Button
                          size="sm"
                          variant="primary"
                          isDisabled={addingItemId === item.id}
                          onPress={() => void handleAddToBundle(selectedStore.id, item.id)}
                        >
                          {addingItemId === item.id ? 'Adding...' : '+ Add'}
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </Card.Content>
            </Card>
          ) : null}
        </div>

        {/* Right: Unified Multi-Store Bundle Cart & Checkout */}
        <div className="lg:col-span-5">
          <Card className="border border-border bg-surface">
            <Card.Header>
              <Card.Title>2. Combined Bundle Checkout</Card.Title>
              <Card.Description>
                {bundleEligible
                  ? 'Ready! One partner will pick up from all stores below.'
                  : 'Add items from at least 2 different stores to bundle.'}
              </Card.Description>
            </Card.Header>
            <Card.Content className="space-y-4">
              {loadingCarts ? (
                <p className="text-sm text-muted">Syncing active carts...</p>
              ) : carts.length === 0 ? (
                <p className="rounded-xl border border-dashed border-border p-4 text-center text-sm text-muted">
                  Your bundle cart is empty. Pick a restaurant and a grocery store on the left to start.
                </p>
              ) : (
                <div className="space-y-3">
                  {carts.map((cart, idx) => (
                    <div
                      key={cart.cartId}
                      className="space-y-2 rounded-2xl border border-border bg-surface-secondary p-3.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Chip size="sm" color="accent" variant="soft">
                            Stop #{idx + 1}
                          </Chip>
                          <span className="text-sm font-semibold text-foreground">
                            {cart.storeName}
                          </span>
                        </div>
                        <Button
                          size="sm"
                          variant="ghost"
                          onPress={() => void handleClearStoreCart(cart.storeId)}
                        >
                          Remove
                        </Button>
                      </div>
                      <div className="space-y-1 text-xs text-muted">
                        {cart.items.map((it) => (
                          <div key={it.id} className="flex justify-between">
                            <span>
                              {it.quantity}× {it.itemName}
                            </span>
                            <span>{formatCurrency(Number(it.unitPrice) * it.quantity, 'INR')}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="space-y-3 border-t border-separator pt-3">
                <AppSelect
                  label="Delivery Address"
                  selectedKey={selectedAddressId}
                  onSelectionChange={(val) => setSelectedAddressId(String(val))}
                  items={addresses.map((a) => ({
                    id: a.id,
                    label: `${a.label} — ${a.addressLine1}, ${a.city}`,
                  }))}
                />

                <AppSelect
                  label="Payment Method"
                  selectedKey={paymentMethod}
                  onSelectionChange={(val) => setPaymentMethod(val as 'online' | 'cod' | 'wallet')}
                  items={[
                    { id: 'online', label: 'Online (UPI / Card)' },
                    { id: 'cod', label: 'Cash on Delivery' },
                    { id: 'wallet', label: 'AllGo Wallet' },
                  ]}
                />

                <AppInput
                  name="bundleNotes"
                  label="Delivery Instructions (optional)"
                  placeholder="Keep hot food separate from chilled groceries..."
                  value={notes}
                  onChange={setNotes}
                />

                <div className="flex items-center justify-between rounded-xl bg-surface-secondary px-3.5 py-2.5">
                  <span className="text-xs font-medium text-muted">Combined Items Subtotal</span>
                  <span className="text-base font-bold text-foreground">
                    {formatCurrency(combinedSubtotal, 'INR')}
                  </span>
                </div>

                <AppButton
                  variant="primary"
                  className="w-full"
                  isDisabled={!bundleEligible || submitting}
                  onPress={() => void handleCheckoutBundle()}
                >
                  {submitting
                    ? 'Placing Combined Bundle...'
                    : `Place ${carts.length}-Store Combo Bundle →`}
                </AppButton>
              </div>
            </Card.Content>
          </Card>
        </div>
      </div>
    </div>
  );
}
