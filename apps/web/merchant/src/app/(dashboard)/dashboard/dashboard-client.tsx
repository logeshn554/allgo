'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Button, Card, Form, Link } from '@heroui/react';
import {
  AppButton,
  AppInput,
  AppSelect,
  AppShell,
  AuthCard,
  AuthFooter,
  AuthHeader,
  AuthLayout,
  DeviceSessionsPanel,
  MapPreview,
  PhoneNumberForm,
  appToast,
  detectCurrentLocation,
  renderNextLink,
  resolveCoordinatesFromAddress,
  type SessionRow,
} from '@org/ui-web';
import type { AuthenticatedIdentity, SubscriptionPlanSummary } from '@org/types';
import { formatCurrency } from '@org/utils';
import { merchantApi, merchantAuthClient } from '../../../lib/auth';
import { MerchantBranchPanel } from './merchant-branch-panel';
import { MerchantOffersPanel } from './merchant-offers-panel';

interface StoreRow {
  id: string;
  name: string;
  verificationStatus: string;
  isDiscoverable: boolean;
  isOpen: boolean;
}

interface StoreOrderRow {
  id: string;
  orderNumber: string;
  orderType: string;
  status: string;
  totalAmount: string;
  currency: string;
  items?: Array<{ id: string; itemName: string; quantity: number; lineTotal: string }>;
}

interface CatalogItemRow {
  id: string;
  name: string;
  itemType: string;
  basePrice: string;
  currency: string;
  isAvailable: boolean;
  quantityOnHand: number | null;
}

const NAV_ITEMS = [
  { id: 'overview', label: 'Stores & Branches' },
  { id: 'catalog', label: 'Catalog & Menu' },
  { id: 'orders', label: 'Incoming Orders' },
  { id: 'plans', label: 'Subscription Plans' },
  { id: 'devices', label: 'Devices' },
];

export default function MerchantStudioPage() {
  const router = useRouter();
  const [identity, setIdentity] = useState<AuthenticatedIdentity | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeNav, setActiveNav] = useState('overview');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Onboarding
  const [ownerName, setOwnerName] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [businessType, setBusinessType] = useState('restaurant');
  const [storeName, setStoreName] = useState('');
  const [addressLine1, setAddressLine1] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [storeCoordinates, setStoreCoordinates] = useState<{ latitude: number; longitude: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [fssai, setFssai] = useState('');

  // Studio data
  const [stores, setStores] = useState<StoreRow[]>([]);
  const [selectedStoreId, setSelectedStoreId] = useState<string>('');
  const [orders, setOrders] = useState<StoreOrderRow[]>([]);
  const [catalogItems, setCatalogItems] = useState<CatalogItemRow[]>([]);
  const [plans, setPlans] = useState<SubscriptionPlanSummary[]>([]);
  const [sessions, setSessions] = useState<SessionRow[]>([]);

  // New item form
  const [itemName, setItemName] = useState('');
  const [itemPrice, setItemPrice] = useState('');
  const [itemType, setItemType] = useState('food');

  const activeMembership = identity?.merchantMemberships[0] ?? null;

  const loadStoreData = useCallback(async (storeId: string) => {
    if (!storeId) {
      setOrders([]);
      setCatalogItems([]);
      return;
    }
    const [ordersRes, itemsRes] = await Promise.allSettled([
      merchantApi.get<StoreOrderRow[]>(`/orders/store/${storeId}`),
      merchantApi.get<CatalogItemRow[]>(`/catalog/stores/${storeId}/items`),
    ]);
    if (ordersRes.status === 'fulfilled') setOrders(ordersRes.value);
    if (itemsRes.status === 'fulfilled') setCatalogItems(itemsRes.value);
  }, []);

  const loadData = useCallback(async () => {
    try {
      const me = await merchantApi.getMe();
      setIdentity(me);
      const membership = me.merchantMemberships[0];
      if (membership) {
        const [storeRes, planRes, sessRes] = await Promise.allSettled([
          merchantApi.get<StoreRow[]>(`/merchants/${membership.merchantAccountId}/stores`),
          merchantApi.get<SubscriptionPlanSummary[]>('/subscriptions/plans'),
          merchantApi.get<SessionRow[]>('/devices/sessions'),
        ]);
        if (storeRes.status === 'fulfilled') {
          setStores(storeRes.value);
          const firstStoreId = storeRes.value[0]?.id || '';
          setSelectedStoreId((prev) => prev || firstStoreId);
        }
        if (planRes.status === 'fulfilled') setPlans(planRes.value);
        if (sessRes.status === 'fulfilled') setSessions(sessRes.value);
      }
    } catch {
      setIdentity(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (selectedStoreId) {
      void loadStoreData(selectedStoreId);
    }
  }, [selectedStoreId, loadStoreData]);

  async function handleDetectStoreLocation() {
    setLocating(true);
    try {
      const detected = await detectCurrentLocation();
      if (!detected) {
        appToast.danger('Location unavailable', 'Enter your store address manually.');
        return;
      }
      setStoreCoordinates({ latitude: detected.latitude, longitude: detected.longitude });
      if (detected.addressLine1) setAddressLine1(detected.addressLine1);
      if (detected.city) setCity(detected.city);
      if (detected.state) setStateName(detected.state);
      if (detected.postalCode) setPostalCode(detected.postalCode);
      appToast.success('Store location detected', detected.city || detected.displayName);
    } finally {
      setLocating(false);
    }
  }

  async function handleOnboard(e: FormEvent) {
    e.preventDefault();
    try {
      let resolved = storeCoordinates;
      if (!resolved) {
        const geocoded = await resolveCoordinatesFromAddress({
          addressLine1,
          city,
          state: stateName,
          postalCode,
        });
        if (!geocoded) {
          appToast.danger('Location required', 'Could not resolve store coordinates. Use Current GPS or verify your address.');
          return;
        }
        resolved = { latitude: geocoded.latitude, longitude: geocoded.longitude };
        setStoreCoordinates(resolved);
      }
      await merchantApi.post('/merchants/onboard', {
        ownerName,
        businessName,
        businessType,
        storeName: storeName || businessName,
        addressLine1: addressLine1.trim(),
        city: city.trim(),
        state: stateName.trim() || city.trim(),
        postalCode: postalCode.trim(),
        latitude: resolved.latitude,
        longitude: resolved.longitude,
        fssaiLicenseNumber: fssai || undefined,
      });
      setStatusMessage('Business submitted for verification!');
      await loadData();
    } catch (err) {
      appToast.danger('Onboarding failed', err instanceof Error ? err.message : 'Unable to submit');
    }
  }

  async function handleCreateItem(e: FormEvent) {
    e.preventDefault();
    if (!selectedStoreId) return;
    const parsedPrice = Number.parseFloat(itemPrice);
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      appToast.danger('Invalid price', 'Enter a valid item price greater than 0.');
      return;
    }
    try {
      await merchantApi.post('/catalog/items', {
        storeId: selectedStoreId,
        name: itemName,
        itemType,
        basePrice: parsedPrice,
      });
      setItemName('');
      setStatusMessage('Catalog item added');
      await loadStoreData(selectedStoreId);
    } catch (err) {
      appToast.danger('Create failed', err instanceof Error ? err.message : 'Unable to add item');
    }
  }

  async function handleOrderTransition(orderId: string, status: string) {
    try {
      await merchantApi.patch(`/orders/${orderId}/status`, { status });
      setStatusMessage(`Order updated to ${status.replace(/_/g, ' ')}`);
      await loadStoreData(selectedStoreId);
    } catch (err) {
      appToast.danger(
        'Order update failed',
        err instanceof Error ? err.message : 'Unable to transition order',
      );
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background text-muted">
        Loading Merchant Studio...
      </div>
    );
  }

  if (!identity) {
    return (
      <AuthLayout
        brandName="AllGo Merchant Studio"
        brandBadge="Business"
        asideTitle="Manage brands, branches, home kitchens & orders."
        asideDescription="Sign in with your business phone number via OTP."
      >
        <AuthCard>
          <AuthHeader
            badge="Merchant Phone OTP"
            title="Merchant Sign In"
            subtitle="Enter your business phone number to receive a 6-digit verification code."
          />
          <Card.Content>
            <PhoneNumberForm
              onSubmit={async (phoneNumber) => {
                const res = await merchantAuthClient.phoneNumber.sendOtp({ phoneNumber });
                if (res.error) throw new Error(res.error.message || 'Failed to send OTP');
                appToast.info('Code sent', `Check ${phoneNumber} for your OTP.`);
                router.push(
                  `/verify-otp?${new URLSearchParams({ phone: phoneNumber, next: '/' }).toString()}`,
                );
              }}
            />
          </Card.Content>
          <AuthFooter>
            <span>
              New merchant or home chef?{' '}
              <Link
                href="/signup"
                render={renderNextLink('/signup')}
                className="text-xs font-medium"
              >
                Register your business
              </Link>
            </span>
          </AuthFooter>
        </AuthCard>
      </AuthLayout>
    );
  }

  if (!activeMembership) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
        <Card className="w-full max-w-lg rounded-2xl border border-border bg-surface p-2 shadow-surface sm:p-3">
          <Card.Header>
            <Card.Title className="text-xl font-semibold">
              Register Your Business or Home Kitchen
            </Card.Title>
          </Card.Header>
          <Card.Content>
            <Form onSubmit={handleOnboard} className="flex flex-col gap-3">
              <AppInput
                name="ownerName"
                label="Owner / Chef Full Name"
                placeholder="Owner / Chef Full Name"
                isRequired
                value={ownerName}
                onChange={setOwnerName}
              />
              <AppSelect
                label="Business Type"
                value={businessType}
                onChange={setBusinessType}
                options={[
                  { value: 'brand', label: 'Brand (Multi-Store)' },
                  { value: 'multi_branch', label: 'Multi-Branch Business' },
                  { value: 'independent_store', label: 'Independent Local Store' },
                  { value: 'restaurant', label: 'Restaurant' },
                  { value: 'home_kitchen', label: 'Home-Based Food Business' },
                  { value: 'individual_seller', label: 'Individual Seller' },
                ]}
              />
              <AppInput
                name="businessName"
                label="Business / Brand Name"
                placeholder="Business / Brand Name"
                isRequired
                value={businessName}
                onChange={setBusinessName}
              />
              <AppInput
                name="storeName"
                label="Primary Store / Kitchen Name"
                placeholder="Primary Store / Kitchen Name"
                value={storeName}
                onChange={setStoreName}
              />
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-muted">Store Location</span>
                <AppButton
                  size="sm"
                  variant="secondary"
                  isLoading={locating}
                  loadingText="Locating..."
                  onPress={() => void handleDetectStoreLocation()}
                >
                  Use Current GPS
                </AppButton>
              </div>
              <AppInput
                name="addressLine1"
                label="Street Address"
                placeholder="Street Address"
                isRequired
                value={addressLine1}
                onChange={(val) => {
                  setAddressLine1(val);
                  setStoreCoordinates(null);
                }}
              />
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <AppInput
                  name="city"
                  label="City"
                  placeholder="City"
                  isRequired
                  value={city}
                  onChange={(val) => {
                    setCity(val);
                    setStoreCoordinates(null);
                  }}
                />
                <AppInput
                  name="state"
                  label="State"
                  placeholder="State"
                  value={stateName}
                  onChange={(val) => {
                    setStateName(val);
                    setStoreCoordinates(null);
                  }}
                />
                <AppInput
                  name="postalCode"
                  label="Postal Code"
                  placeholder="Postal Code"
                  value={postalCode}
                  onChange={setPostalCode}
                />
              </div>
              {storeCoordinates ? (
                <MapPreview
                  point={storeCoordinates}
                  label={[storeName || addressLine1, city].filter(Boolean).join(', ') || 'Store Location'}
                  compact
                />
              ) : null}
              {businessType === 'home_kitchen' || businessType === 'restaurant' ? (
                <AppInput
                  name="fssai"
                  label="FSSAI / Food Safety License Number"
                  placeholder="FSSAI / Food Safety License Number"
                  value={fssai}
                  onChange={setFssai}
                />
              ) : null}
              <AppButton type="submit" variant="primary" className="mt-1 w-full">
                Complete Merchant Onboarding
              </AppButton>
            </Form>
          </Card.Content>
        </Card>
      </div>
    );
  }

  return (
    <AppShell
      appName="Merchant Studio"
      badgeText={`${activeMembership.businessType} · ${activeMembership.verificationStatus}`}
      userLabel={activeMembership.merchantName}
      navItems={NAV_ITEMS}
      activeNav={activeNav}
      onSelectNav={setActiveNav}
      onSignOut={async () => {
        await merchantAuthClient.signOut();
        setIdentity(null);
      }}
    >
      {statusMessage ? (
        <div className="mb-4 rounded-xl border border-success/30 bg-success/10 px-4 py-2.5 text-sm text-success">
          {statusMessage}
        </div>
      ) : null}

      {activeNav === 'overview' ? (
        <div className="space-y-5">
          <div className="rounded-2xl border border-border bg-surface p-6 shadow-surface">
          <h2 className="text-lg font-semibold text-foreground">Your Stores & Branches</h2>
          <div className="mt-4 divide-y divide-separator">
            {stores.map((s) => (
              <div key={s.id} className="flex items-center justify-between py-3">
                <div>
                  <p className="text-sm font-medium text-foreground">{s.name}</p>
                  <p className="text-xs text-muted">
                    Verification: {s.verificationStatus} · Discoverable:{' '}
                    {s.isDiscoverable ? 'Yes' : 'Pending Admin Approval'}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant={s.isOpen ? 'danger-soft' : 'secondary'}
                    onPress={async () => {
                      try {
                        await merchantApi.patch(`/merchants/stores/${s.id}/status`, {
                          isOpen: !s.isOpen,
                        });
                        setStatusMessage(`${s.name} is now ${!s.isOpen ? 'Open' : 'Closed'}.`);
                        await loadData();
                      } catch (err) {
                        appToast.danger(
                          'Status update failed',
                          err instanceof Error ? err.message : 'Unable to update store status',
                        );
                      }
                    }}
                  >
                    {s.isOpen ? 'Close Store' : 'Open Store'}
                  </Button>
                  <Button
                    size="sm"
                    variant={selectedStoreId === s.id ? 'primary' : 'outline'}
                    onPress={() => setSelectedStoreId(s.id)}
                  >
                    {selectedStoreId === s.id ? 'Selected' : 'Select'}
                  </Button>
                </div>
              </div>
            ))}
          </div>
          </div>
          <MerchantBranchPanel
            merchantAccountId={activeMembership.merchantAccountId}
            onCreated={loadData}
          />
        </div>
      ) : null}

      {activeNav === 'catalog' ? (
        <div className="space-y-4">
          <Card className="rounded-2xl border border-border bg-surface p-2 shadow-surface sm:p-3">
            <Card.Header>
              <Card.Title className="text-lg font-semibold">Add Product or Menu Item</Card.Title>
            </Card.Header>
            <Card.Content>
              <Form onSubmit={handleCreateItem} className="grid items-end gap-3 sm:grid-cols-4">
                <AppInput
                  name="itemName"
                  label="Item Name"
                  placeholder="Item Name"
                  isRequired
                  value={itemName}
                  onChange={setItemName}
                />
                <AppSelect
                  label="Category"
                  value={itemType}
                  onChange={setItemType}
                  options={[
                    { value: 'food', label: 'Food Menu Item' },
                    { value: 'home_food', label: 'Home-Cooked Meal' },
                    { value: 'grocery', label: 'Grocery' },
                    { value: 'product', label: 'General Product' },
                  ]}
                />
                <AppInput
                  name="itemPrice"
                  type="number"
                  label="Price"
                  placeholder="199"
                  isRequired
                  value={itemPrice}
                  onChange={setItemPrice}
                />
                <AppButton type="submit" variant="primary" className="w-full">
                  Add Item
                </AppButton>
              </Form>
            </Card.Content>
          </Card>

          <div className="rounded-2xl border border-border bg-surface p-6 shadow-surface">
            <h2 className="text-lg font-semibold text-foreground">Store Catalog Items</h2>
            <div className="mt-4 divide-y divide-separator">
              {catalogItems.length === 0 ? (
                <p className="py-4 text-sm text-muted">No catalog items for this store yet.</p>
              ) : (
                catalogItems.map((item) => (
                  <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div>
                      <p className="text-sm font-medium text-foreground">
                        {item.name} · {formatCurrency(item.basePrice, item.currency)}
                      </p>
                      <p className="text-xs text-muted">
                        Stock: {item.quantityOnHand ?? 0} · {item.isAvailable ? 'Available' : 'Unavailable'}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant="secondary"
                        onPress={async () => {
                          try {
                            await merchantApi.patch(`/catalog/items/${item.id}`, {
                              isAvailable: !item.isAvailable,
                            });
                            await loadStoreData(selectedStoreId);
                          } catch (err) {
                            appToast.danger('Update failed', err instanceof Error ? err.message : 'Error');
                          }
                        }}
                      >
                        {item.isAvailable ? 'Mark Unavailable' : 'Mark Available'}
                      </Button>
                      <Button
                        size="sm"
                        variant="danger-soft"
                        onPress={async () => {
                          try {
                            await merchantApi.delete(`/catalog/items/${item.id}`);
                            setStatusMessage(`Removed ${item.name}`);
                            await loadStoreData(selectedStoreId);
                          } catch (err) {
                            appToast.danger('Delete failed', err instanceof Error ? err.message : 'Error');
                          }
                        }}
                      >
                        Delete
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      ) : null}

      {activeNav === 'orders' ? (
        <div className="rounded-2xl border border-border bg-surface p-6 shadow-surface">
          <h2 className="text-lg font-semibold text-foreground">Incoming Store Orders</h2>
          <div className="mt-4 divide-y divide-separator">
            {orders.length === 0 ? (
              <p className="py-4 text-sm text-muted">No incoming orders yet.</p>
            ) : (
              orders.map((ord) => (
                <div
                  key={ord.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <div>
                    <p className="text-sm font-medium text-foreground">
                      {ord.orderNumber} · {formatCurrency(ord.totalAmount, ord.currency)}
                    </p>
                    <p className="text-xs text-muted">Status: {ord.status}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {ord.status === 'confirmed' ? (
                      <Button
                        size="sm"
                        variant="primary"
                        onPress={() => handleOrderTransition(ord.id, 'merchant_accepted')}
                      >
                        Accept
                      </Button>
                    ) : null}
                    {ord.status === 'merchant_accepted' ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        onPress={() => handleOrderTransition(ord.id, 'preparing')}
                      >
                        Start Preparing
                      </Button>
                    ) : null}
                    {ord.status === 'merchant_accepted' || ord.status === 'preparing' ? (
                      <Button
                        size="sm"
                        variant="primary"
                        onPress={() => handleOrderTransition(ord.id, 'ready_for_pickup')}
                      >
                        Ready for Pickup
                      </Button>
                    ) : null}
                    {ord.status === 'confirmed' ||
                    ord.status === 'merchant_accepted' ||
                    ord.status === 'preparing' ? (
                      <Button
                        size="sm"
                        variant="danger-soft"
                        onPress={() => handleOrderTransition(ord.id, 'cancelled')}
                      >
                        Cancel
                      </Button>
                    ) : null}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      ) : null}

      {activeNav === 'offers' ? <MerchantOffersPanel storeId={selectedStoreId} /> : null}

      {activeNav === 'plans' ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {plans.map((plan) => (
            <div
              key={plan.id}
              className="rounded-2xl border border-border bg-surface p-5 shadow-surface"
            >
              <h3 className="text-base font-semibold text-foreground">{plan.name}</h3>
              <p className="mt-1 text-xl font-semibold tabular-nums">
                {formatCurrency(plan.monthlyPrice)}/mo
              </p>
              <p className="mt-2 text-xs text-muted">
                Up to {plan.maxStores} stores · {plan.maxProducts} products
              </p>
              <Button
                size="sm"
                variant="primary"
                className="mt-4 w-full"
                onPress={async () => {
                  await merchantApi.post(
                    `/subscriptions/merchant/${activeMembership.merchantAccountId}/subscribe`,
                    { planId: plan.id, billingCycle: 'monthly' },
                  );
                  setStatusMessage(`Subscribed to ${plan.name} plan`);
                }}
              >
                Select Plan
              </Button>
            </div>
          ))}
        </div>
      ) : null}

      {activeNav === 'devices' ? (
        <DeviceSessionsPanel
          sessions={sessions}
          onRevokeSession={async (sessionId) => {
            await merchantApi.delete(`/devices/sessions/${sessionId}`);
            await loadData();
          }}
          onRevokeOtherSessions={async () => {
            await merchantApi.post('/devices/sessions/revoke-others');
            await loadData();
          }}
        />
      ) : null}
    </AppShell>
  );
}
