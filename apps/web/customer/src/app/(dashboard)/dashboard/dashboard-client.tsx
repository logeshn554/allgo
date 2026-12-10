'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { ApiClientError } from '@org/api-client';
import { Button, Card, Form, Link } from '@heroui/react';
import {
  AppButton,
  AppInput,
  AppShell,
  AuthCard,
  AuthFooter,
  AuthHeader,
  AuthLayout,
  DeviceSessionsPanel,
  MapPreview,
  PhoneNumberForm,
  appToast,
  renderNextLink,
  type SessionRow,
} from '@org/ui-web';
import type { AuthenticatedIdentity, FareEstimateResult } from '@org/types';
import { formatCurrency, formatDistanceKm } from '@org/utils';
import { customerApi, customerAuthClient } from '../../../lib/auth';
import {
  CustomerAddressesPanel,
  CustomerMyRidesPanel,
  CustomerNotificationsPanel,
} from './customer-extras-panel';
import { ParcelPorterPanel } from './parcel-porter-panel';
import { SmartBundlePanel } from './smart-bundle-panel';
import { SuperAppHeroHub } from './superapp-hero-hub';

interface NearbyStore {
  storeId: string;
  storeName: string;
  merchantAccountId: string;
  businessType: string;
  brandId: string | null;
  brandName: string | null;
  publicArea: string;
  distanceKm: number;
  isServiceable: boolean;
  isOpen: boolean;
}

interface CatalogItemRow {
  id: string;
  storeId: string;
  name: string;
  description: string | null;
  itemType: string;
  basePrice: string;
  currency: string;
}

interface CustomerAddress {
  id: string;
  label: string;
  addressLine1: string;
  city: string;
}

interface CustomerOrder {
  id: string;
  orderNumber: string;
  storeNameSnapshot: string;
  status: string;
  totalAmount: string;
  currency: string;
}

interface WebOrderDetail extends CustomerOrder {
  storeId?: string;
  orderType?: string;
  driver?: {
    name: string;
    phone?: string | null;
    vehicleNumber?: string | null;
    latitude?: number | null;
    longitude?: number | null;
  } | null;
  timeline?: Array<{ toStatus: string; createdAt: string; reason?: string | null }>;
}

interface SubscriptionRow {
  id: string;
  targetType: string;
  targetId: string;
}

const NAV_ITEMS = [
  { id: 'discover', label: 'Discover' },
  { id: 'bundle', label: 'Combo Bundle' },
  { id: 'parcel', label: 'Send Parcel' },
  { id: 'rides', label: 'Book Ride' },
  { id: 'orders', label: 'Orders' },
  { id: 'addresses', label: 'Addresses' },
  { id: 'notifications', label: 'Alerts' },
  { id: 'subscriptions', label: 'Following' },
  { id: 'devices', label: 'Devices' },
];

export default function CustomerPage() {
  const router = useRouter();
  const [identity, setIdentity] = useState<AuthenticatedIdentity | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeNav, setActiveNav] = useState('discover');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [sectionErrors, setSectionErrors] = useState<{
    addresses?: string;
    orders?: string;
    subscriptions?: string;
    sessions?: string;
    nearby?: string;
  }>({});

  // Onboarding state
  const [displayName, setDisplayName] = useState('');
  const [addressLine1, setAddressLine1] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [postalCode, setPostalCode] = useState('');

  // Discovery & ordering state
  const [lat, setLat] = useState<number | null>(null);
  const [lon, setLon] = useState<number | null>(null);
  const [businessFilter, setBusinessFilter] = useState('');
  const [nearbyStores, setNearbyStores] = useState<NearbyStore[]>([]);
  const [selectedStore, setSelectedStore] = useState<NearbyStore | null>(null);
  const [storeItems, setStoreItems] = useState<CatalogItemRow[]>([]);
  const [addresses, setAddresses] = useState<CustomerAddress[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string>('');
  const [webCart, setWebCart] = useState<Array<{ item: CatalogItemRow; quantity: number }>>([]);
  const [checkoutPaymentMethod, setCheckoutPaymentMethod] = useState<'online' | 'cod' | 'wallet'>(
    'online',
  );
  const [offerCode, setOfferCode] = useState('');
  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const [hasMoreOrders, setHasMoreOrders] = useState(false);
  const [trackedOrder, setTrackedOrder] = useState<WebOrderDetail | null>(null);
  const [subscriptions, setSubscriptions] = useState<SubscriptionRow[]>([]);
  const [sessions, setSessions] = useState<SessionRow[]>([]);

  // Ride booking state
  const [pickupAddress, setPickupAddress] = useState('');
  const [dropoffAddress, setDropoffAddress] = useState('');
  const [dropoffCoords, setDropoffCoords] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);
  const [fareEstimates, setFareEstimates] = useState<FareEstimateResult[]>([]);
  const [pitStopStoreId, setPitStopStoreId] = useState<string>('');
  const [ridesRefreshTick, setRidesRefreshTick] = useState(0);
  const [reviewOrderId, setReviewOrderId] = useState<string | null>(null);
  const [reviewRating, setReviewRating] = useState<number>(5);
  const [reviewComment, setReviewComment] = useState<string>('');
  const orderKeyRef = useRef<{ itemId: string; key: string } | null>(null);
  const rideKeyRef = useRef<{ categoryId: string; key: string } | null>(null);

  const loadData = useCallback(async () => {
    setAuthError(null);
    try {
      const me = await customerApi.getMe();
      setIdentity(me);
      if (me.customerProfile) {
        const [addrRes, orderRes, subRes, sessRes] = await Promise.allSettled([
          customerApi.get<CustomerAddress[]>('/customers/addresses'),
          customerApi.get<CustomerOrder[]>('/orders/mine?limit=20&offset=0'),
          customerApi.get<SubscriptionRow[]>('/subscriptions/customer/mine'),
          customerApi.get<SessionRow[]>('/devices/sessions'),
        ]);
        const nextErrors: {
          addresses?: string;
          orders?: string;
          subscriptions?: string;
          sessions?: string;
        } = {};
        if (addrRes.status === 'fulfilled') {
          setAddresses(addrRes.value);
          if (addrRes.value[0]) {
            setSelectedAddressId((prev) => prev || addrRes.value[0].id);
          }
        } else {
          nextErrors.addresses =
            addrRes.reason instanceof Error ? addrRes.reason.message : 'Failed to load addresses';
        }

        if (orderRes.status === 'fulfilled') {
          setOrders(orderRes.value);
          setHasMoreOrders(orderRes.value.length === 20);
        } else {
          nextErrors.orders =
            orderRes.reason instanceof Error ? orderRes.reason.message : 'Failed to load orders';
        }

        if (subRes.status === 'fulfilled') setSubscriptions(subRes.value);
        else
          nextErrors.subscriptions =
            subRes.reason instanceof Error ? subRes.reason.message : 'Failed to load subscriptions';

        if (sessRes.status === 'fulfilled') setSessions(sessRes.value);
        else
          nextErrors.sessions =
            sessRes.reason instanceof Error ? sessRes.reason.message : 'Failed to load sessions';

        setSectionErrors((prev) => ({ ...prev, ...nextErrors }));
      }
    } catch (err) {
      if (err instanceof ApiClientError && err.statusCode === 401) {
        setIdentity(null);
      } else {
        setAuthError(err instanceof Error ? err.message : 'Failed to load account status');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const loadNearby = useCallback(async () => {
    if (lat === null || lon === null) return;
    try {
      const params = new URLSearchParams({
        latitude: String(lat),
        longitude: String(lon),
        radiusKm: '15',
      });
      if (businessFilter) {
        params.set('businessType', businessFilter);
      }
      const list = await customerApi.get<NearbyStore[]>(`/discovery/nearby?${params.toString()}`);
      setNearbyStores(list);
      setSectionErrors((prev) => ({ ...prev, nearby: undefined }));
    } catch (err) {
      setSectionErrors((prev) => ({
        ...prev,
        nearby: err instanceof Error ? err.message : 'Failed to load nearby stores',
      }));
    }
  }, [lat, lon, businessFilter]);

  useEffect(() => {
    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setLat(pos.coords.latitude);
          setLon(pos.coords.longitude);
        },
        () => {
          // Leave null until user enters or grants location
        },
      );
    }
  }, []);

  useEffect(() => {
    void loadData();
    void loadNearby();
  }, [loadData, loadNearby]);

  async function geocodeAddress(
    query: string,
  ): Promise<{ latitude: number; longitude: number } | null> {
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(query)}`,
      );
      if (!res.ok) return null;
      const rows = (await res.json()) as Array<{ lat?: string; lon?: string }>;
      const first = rows[0];
      if (!first?.lat || !first?.lon) return null;
      const parsedLat = Number.parseFloat(first.lat);
      const parsedLon = Number.parseFloat(first.lon);
      if (!Number.isFinite(parsedLat) || !Number.isFinite(parsedLon)) return null;
      return { latitude: parsedLat, longitude: parsedLon };
    } catch {
      return null;
    }
  }

  async function handleOnboard(e: FormEvent) {
    e.preventDefault();
    setStatusMessage(null);
    setErrorMessage(null);
    if (!stateName.trim() || !postalCode.trim()) {
      setErrorMessage('State and postal code are required');
      return;
    }
    try {
      let coords =
        lat !== null && lon !== null && (lat !== 0 || lon !== 0)
          ? { latitude: lat, longitude: lon }
          : null;
      if (!coords) {
        coords = await geocodeAddress(`${addressLine1}, ${city}, ${stateName} ${postalCode}`);
      }
      if (!coords) {
        setErrorMessage('Please allow location access or enter a geocodable address');
        return;
      }
      setLat(coords.latitude);
      setLon(coords.longitude);
      await customerApi.post('/customers/onboard', {
        displayName,
        defaultAddress: {
          label: 'Home',
          addressLine1,
          city,
          state: stateName.trim(),
          postalCode: postalCode.trim(),
          latitude: coords.latitude,
          longitude: coords.longitude,
        },
      });
      setStatusMessage('Welcome to AllGo!');
      await loadData();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to complete onboarding');
    }
  }

  async function handleOpenStore(store: NearbyStore) {
    setStatusMessage(null);
    setErrorMessage(null);
    setSelectedStore(store);
    try {
      const items = await customerApi.get<CatalogItemRow[]>(
        `/catalog/stores/${store.storeId}/items`,
      );
      setStoreItems(items);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to load store catalog');
      setStoreItems([]);
    }
  }

  async function handleFollowStore(store: NearbyStore) {
    setStatusMessage(null);
    setErrorMessage(null);
    try {
      await customerApi.post('/subscriptions/customer/follow', {
        targetType: store.businessType === 'home_kitchen' ? 'home_kitchen' : 'store',
        targetId: store.storeId,
      });
      setStatusMessage(`Subscribed to ${store.storeName}`);
      await loadData();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to follow store');
    }
  }

  async function handleEstimateRide(e: FormEvent) {
    e.preventDefault();
    setStatusMessage(null);
    setErrorMessage(null);
    try {
      const trimmedPickup = pickupAddress.trim();
      const useSavedPickup =
        (!trimmedPickup || trimmedPickup.toLowerCase() === 'current location') &&
        lat !== null &&
        lon !== null;
      const pickup = useSavedPickup
        ? { latitude: lat, longitude: lon }
        : await geocodeAddress(trimmedPickup);
      const dropoff = await geocodeAddress(dropoffAddress);
      if (!pickup || !dropoff) {
        setErrorMessage(
          'Could not resolve pickup or dropoff coordinates; please enter specific addresses.',
        );
        return;
      }
      setLat(pickup.latitude);
      setLon(pickup.longitude);
      setDropoffCoords(dropoff);
      const estimates = await customerApi.post<FareEstimateResult[]>('/rides/estimate', {
        pickupLatitude: pickup.latitude,
        pickupLongitude: pickup.longitude,
        dropoffLatitude: dropoff.latitude,
        dropoffLongitude: dropoff.longitude,
      });
      setFareEstimates(estimates);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to estimate ride');
    }
  }

  async function handleRequestRide(categoryId: string) {
    setStatusMessage(null);
    setErrorMessage(null);
    if (lat === null || lon === null || !dropoffCoords) {
      setErrorMessage('Please estimate the ride with valid pickup and dropoff addresses first');
      return;
    }
    try {
      if (!rideKeyRef.current || rideKeyRef.current.categoryId !== categoryId) {
        rideKeyRef.current = { categoryId, key: `ride_${crypto.randomUUID()}` };
      }
      await customerApi.post('/rides/request', {
        categoryId,
        pickupAddress,
        pickupLatitude: lat,
        pickupLongitude: lon,
        dropoffAddress,
        dropoffLatitude: dropoffCoords.latitude,
        dropoffLongitude: dropoffCoords.longitude,
        paymentMethod: 'cash',
        idempotencyKey: rideKeyRef.current.key,
      });
      rideKeyRef.current = null;
      const pitStopStore = nearbyStores.find((s) => s.storeId === pitStopStoreId);
      setStatusMessage(
        pitStopStore
          ? `Ride requested with 3-min Pit-Stop at ${pitStopStore.storeName} (₹0 extra delivery fee)!`
          : 'Ride requested! Searching for nearby mobility partner.',
      );
      setPitStopStoreId('');
      setFareEstimates([]);
      setRidesRefreshTick((n) => n + 1);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to request ride');
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background text-muted">
        Loading AllGo Customer...
      </div>
    );
  }

  if (!identity && authError) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-background px-4 text-center">
        <p className="text-sm text-danger">{authError}</p>
        <AppButton size="sm" variant="primary" onPress={() => void loadData()}>
          Retry
        </AppButton>
      </div>
    );
  }

  if (!identity) {
    return (
      <AuthLayout
        brandName="AllGo"
        brandBadge="Customer"
        asideTitle="Discover local stores, food, home chefs & rides."
        asideDescription="Sign in with your phone number using a fast one-time verification code."
      >
        <AuthCard>
          <AuthHeader
            badge="Phone OTP"
            title="Sign in to AllGo"
            subtitle="Enter your phone number to receive a 6-digit verification code."
          />
          <Card.Content>
            <PhoneNumberForm
              onSubmit={async (phoneNumber) => {
                const res = await customerAuthClient.phoneNumber.sendOtp({ phoneNumber });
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
              New to AllGo?{' '}
              <Link
                href="/signup"
                render={renderNextLink('/signup')}
                className="text-xs font-medium"
              >
                Create an account
              </Link>
            </span>
          </AuthFooter>
        </AuthCard>
      </AuthLayout>
    );
  }

  if (!identity.customerProfile) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4">
        <Card className="w-full max-w-md rounded-2xl border border-border bg-surface p-2 shadow-surface sm:p-3">
          <Card.Header>
            <Card.Title className="text-xl font-semibold">
              Complete Your Customer Profile
            </Card.Title>
          </Card.Header>
          <Card.Content>
            <Form onSubmit={handleOnboard} className="flex flex-col gap-3">
              {errorMessage ? (
                <div className="rounded-xl border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">
                  {errorMessage}
                </div>
              ) : null}
              <AppInput
                name="displayName"
                label="Your Name"
                placeholder="Your Name"
                isRequired
                value={displayName}
                onChange={setDisplayName}
              />
              <AppInput
                name="addressLine1"
                label="Delivery Address"
                placeholder="Delivery Address"
                isRequired
                value={addressLine1}
                onChange={setAddressLine1}
              />
              <AppInput
                name="city"
                label="City"
                placeholder="City"
                isRequired
                value={city}
                onChange={setCity}
              />
              <div className="grid grid-cols-2 gap-3">
                <AppInput
                  name="stateName"
                  label="State"
                  placeholder="State"
                  isRequired
                  value={stateName}
                  onChange={setStateName}
                />
                <AppInput
                  name="postalCode"
                  label="Postal Code"
                  placeholder="Postal code"
                  isRequired
                  value={postalCode}
                  onChange={setPostalCode}
                />
              </div>
              <AppButton type="submit" variant="primary" className="mt-1 w-full">
                Save &amp; Start Exploring
              </AppButton>
            </Form>
          </Card.Content>
        </Card>
      </div>
    );
  }

  return (
    <AppShell
      appName="AllGo"
      badgeText="Customer"
      userLabel={identity.customerProfile.displayName}
      navItems={NAV_ITEMS}
      activeNav={activeNav}
      onSelectNav={setActiveNav}
      onSignOut={async () => {
        await customerAuthClient.signOut();
        setIdentity(null);
      }}
    >
      {statusMessage ? (
        <div className="mb-4 flex items-center justify-between rounded-xl border border-success/30 bg-success/10 px-4 py-2.5 text-sm text-success">
          <span>{statusMessage}</span>
          <button
            type="button"
            className="text-xs underline"
            onClick={() => setStatusMessage(null)}
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {errorMessage ? (
        <div className="mb-4 flex items-center justify-between rounded-xl border border-danger/30 bg-danger/10 px-4 py-2.5 text-sm text-danger">
          <span>{errorMessage}</span>
          <button type="button" className="text-xs underline" onClick={() => setErrorMessage(null)}>
            Dismiss
          </button>
        </div>
      ) : null}

      {Object.values(sectionErrors).some(Boolean) ? (
        <div className="mb-4 rounded-xl border border-danger/30 bg-danger/10 px-4 py-2.5 text-sm text-danger">
          {Object.values(sectionErrors).filter(Boolean).join(' · ')}
        </div>
      ) : null}

      {activeNav === 'discover' ? (
        <div className="flex flex-col gap-6">
          <SuperAppHeroHub
            totalOrders={orders.length}
            nearbyCount={nearbyStores.length}
            onSelectService={(action) => {
              if (action === 'food') {
                setBusinessFilter('restaurant');
              } else if (action === 'grocery') {
                setBusinessFilter('independent_store');
              } else if (action === 'rides' || action === 'pitstop') {
                setActiveNav('rides');
              } else if (action === 'parcel') {
                setActiveNav('parcel');
              } else if (action === 'bundle') {
                setActiveNav('bundle');
              }
            }}
          />
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-surface p-4">
            <div className="flex flex-wrap gap-2">
              {[
                { value: '', label: 'All Nearby' },
                { value: 'restaurant', label: 'Restaurants' },
                { value: 'home_kitchen', label: 'Home Chefs' },
                { value: 'independent_store', label: 'Grocery & Stores' },
                { value: 'brand', label: 'Brands' },
              ].map((tab) => (
                <Button
                  key={tab.label}
                  size="sm"
                  variant={businessFilter === tab.value ? 'primary' : 'outline'}
                  onPress={() => setBusinessFilter(tab.value)}
                >
                  {tab.label}
                </Button>
              ))}
            </div>
            <Button
              size="sm"
              variant="secondary"
              onPress={() => {
                if (typeof navigator !== 'undefined' && navigator.geolocation) {
                  navigator.geolocation.getCurrentPosition((pos) => {
                    setLat(pos.coords.latitude);
                    setLon(pos.coords.longitude);
                  });
                }
              }}
            >
              Use Current Location
            </Button>
          </div>

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {nearbyStores.length === 0 ? (
              <p className="text-sm text-muted">
                No approved stores nearby yet. Check back soon or adjust your location.
              </p>
            ) : (
              nearbyStores.map((store) => (
                <div
                  key={store.storeId}
                  className="flex flex-col justify-between rounded-2xl border border-border bg-surface p-5 shadow-surface"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-base font-semibold text-foreground">{store.storeName}</h3>
                      <span className="rounded-full bg-surface-secondary px-2 py-0.5 text-xs text-muted">
                        {formatDistanceKm(store.distanceKm)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-muted">
                      {store.businessType} · {store.publicArea}
                    </p>
                  </div>
                  <div className="mt-4 flex gap-2">
                    <Button size="sm" variant="primary" onPress={() => handleOpenStore(store)}>
                      Browse Menu
                    </Button>
                    <Button size="sm" variant="outline" onPress={() => handleFollowStore(store)}>
                      Subscribe
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>

          {selectedStore ? (
            <div className="rounded-2xl border border-border bg-surface p-6 shadow-surface">
              <h2 className="text-lg font-semibold text-foreground">
                {selectedStore.storeName} · Catalog
              </h2>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {storeItems.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between rounded-xl border border-border p-4"
                  >
                    <div>
                      <p className="font-medium text-foreground">{item.name}</p>
                      <p className="text-xs text-muted">
                        {formatCurrency(item.basePrice, item.currency)}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="primary"
                      onPress={() => {
                        setWebCart((prev) => {
                          const existing = prev.find((line) => line.item.id === item.id);
                          if (existing) {
                            return prev.map((line) =>
                              line.item.id === item.id
                                ? { ...line, quantity: line.quantity + 1 }
                                : line,
                            );
                          }
                          const storeIds = new Set(prev.map((l) => l.item.storeId));
                          if (!storeIds.has(item.storeId) && storeIds.size >= 3) {
                            setErrorMessage('Multi-checkout supports up to 3 stores per bundle.');
                            return prev;
                          }
                          return [...prev, { item, quantity: 1 }];
                        });
                        setStatusMessage(`Added ${item.name} to cart`);
                      }}
                    >
                      Add to Cart
                    </Button>
                  </div>
                ))}
              </div>

              {webCart.length > 0 ? (() => {
                const storeMap = new Map<string, { storeId: string; orderType: string; count: number }>();
                for (const line of webCart) {
                  const prevStore = storeMap.get(line.item.storeId);
                  const normType =
                    line.item.itemType === 'home_food'
                      ? 'home_food'
                      : line.item.itemType === 'grocery'
                        ? 'grocery'
                        : line.item.itemType === 'product'
                          ? 'product'
                          : 'food';
                  storeMap.set(line.item.storeId, {
                    storeId: line.item.storeId,
                    orderType: prevStore?.orderType ?? normType,
                    count: (prevStore?.count ?? 0) + line.quantity,
                  });
                }
                const distinctStores = Array.from(storeMap.values());
                const isMultiCheckout = distinctStores.length >= 2;
                return (
                <div className="mt-6 rounded-xl border border-border bg-background p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-semibold text-foreground">
                        Cart &amp; Checkout ({webCart.reduce((s, l) => s + l.quantity, 0)} items)
                      </h3>
                      {isMultiCheckout ? (
                        <span className="rounded-full bg-accent/15 px-2.5 py-0.5 text-xs font-semibold text-accent">
                          Grocery + Food Multi-Checkout ({distinctStores.length} stores · 1 Delivery Fee)
                        </span>
                      ) : null}
                    </div>
                    <Button size="sm" variant="outline" onPress={() => setWebCart([])}>
                      Clear
                    </Button>
                  </div>
                  <div className="mt-3 flex flex-col gap-2">
                    {webCart.map((line) => (
                      <div key={line.item.id} className="flex items-center justify-between text-sm">
                        <span className="flex items-center gap-2">
                          <span>
                            {line.item.name} × {line.quantity}
                          </span>
                          <span className="rounded bg-surface-secondary px-1.5 py-0.5 text-[10px] font-semibold uppercase text-muted">
                            {line.item.itemType.replace(/_/g, ' ')}
                          </span>
                        </span>
                        <div className="flex items-center gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onPress={() =>
                              setWebCart((prev) =>
                                prev
                                  .map((l) =>
                                    l.item.id === line.item.id
                                      ? { ...l, quantity: l.quantity - 1 }
                                      : l,
                                  )
                                  .filter((l) => l.quantity > 0),
                              )
                            }
                          >
                            -
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onPress={() =>
                              setWebCart((prev) =>
                                prev.map((l) =>
                                  l.item.id === line.item.id
                                    ? { ...l, quantity: l.quantity + 1 }
                                    : l,
                                ),
                              )
                            }
                          >
                            +
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="mt-4 grid gap-3 sm:grid-cols-3">
                    <select
                      aria-label="Delivery Address"
                      className="rounded-lg border border-border bg-surface px-3 py-2 text-sm"
                      value={selectedAddressId}
                      onChange={(e) => setSelectedAddressId(e.target.value)}
                    >
                      {addresses.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.label}: {a.addressLine1}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="Payment Method"
                      className="rounded-lg border border-border bg-surface px-3 py-2 text-sm"
                      value={checkoutPaymentMethod}
                      onChange={(e) =>
                        setCheckoutPaymentMethod(e.target.value as 'online' | 'cod' | 'wallet')
                      }
                    >
                      <option value="online">Online</option>
                      <option value="cod">Cash (COD)</option>
                      <option value="wallet">Wallet</option>
                    </select>
                    {!isMultiCheckout ? (
                      <AppInput
                        name="offerCode"
                        label="Offer Code"
                        placeholder="Promo code (optional)"
                        value={offerCode}
                        onChange={setOfferCode}
                      />
                    ) : (
                      <div className="flex items-center rounded-lg border border-accent/30 bg-accent/5 px-3 py-2 text-xs font-medium text-accent">
                        Single shared delivery fee applied automatically
                      </div>
                    )}
                  </div>
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <Button
                      size="sm"
                      variant="primary"
                      onPress={async () => {
                        setStatusMessage(null);
                        setErrorMessage(null);
                        const firstLine = webCart[0];
                        if (!firstLine) return;
                        const addrId = selectedAddressId || addresses[0]?.id;
                        if (!addrId) {
                          setErrorMessage('Please add a delivery address first');
                          return;
                        }
                        try {
                          for (const st of distinctStores) {
                            await customerApi.delete(`/cart/${st.storeId}`).catch(() => null);
                          }
                          for (const line of webCart) {
                            await customerApi.post('/cart/items', {
                              storeId: line.item.storeId,
                              catalogItemId: line.item.id,
                              quantity: line.quantity,
                            });
                          }
                          if (
                            !orderKeyRef.current ||
                            orderKeyRef.current.itemId !== firstLine.item.id
                          ) {
                            orderKeyRef.current = {
                              itemId: firstLine.item.id,
                              key: `web_${crypto.randomUUID()}`,
                            };
                          }
                          if (isMultiCheckout) {
                            await customerApi.post('/orders/bundle', {
                              stores: distinctStores.slice(0, 3).map((s) => ({
                                storeId: s.storeId,
                                orderType: s.orderType,
                              })),
                              addressId: addrId,
                              paymentMethod: checkoutPaymentMethod,
                              idempotencyKey: orderKeyRef.current.key,
                            });
                            orderKeyRef.current = null;
                            setWebCart([]);
                            setOfferCode('');
                            setStatusMessage(
                              `Multi-Store Combo Bundle (${distinctStores.length} stores) placed with 1 delivery fee!`,
                            );
                            setActiveNav('orders');
                            await loadData();
                          } else {
                            const created = await customerApi.post<CustomerOrder>('/orders', {
                              storeId: firstLine.item.storeId,
                              addressId: addrId,
                              orderType:
                                firstLine.item.itemType === 'home_food'
                                  ? 'home_food'
                                  : firstLine.item.itemType,
                              paymentMethod: checkoutPaymentMethod,
                              ...(offerCode.trim() ? { offerCode: offerCode.trim() } : {}),
                              idempotencyKey: orderKeyRef.current.key,
                            });
                            orderKeyRef.current = null;
                            setWebCart([]);
                            setOfferCode('');
                            setStatusMessage(`Order ${created.orderNumber} placed!`);
                            setActiveNav('orders');
                            await loadData();
                          }
                        } catch (err) {
                          setErrorMessage(
                            err instanceof Error ? err.message : 'Failed to place order',
                          );
                        }
                      }}
                    >
                      {isMultiCheckout
                        ? `Place ${distinctStores.length}-Store Multi-Checkout Bundle`
                        : 'Place Order'}
                    </Button>
                    {!isMultiCheckout ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        onPress={async () => {
                          try {
                            for (const line of webCart) {
                              await customerApi.post('/cart/items', {
                                storeId: line.item.storeId,
                                catalogItemId: line.item.id,
                                quantity: line.quantity,
                              });
                            }
                            setActiveNav('bundle');
                          } catch {
                            setActiveNav('bundle');
                          }
                        }}
                      >
                        + Add Grocery / Food (1 Fee Multi-Checkout)
                      </Button>
                    ) : null}
                  </div>
                </div>
                );
              })() : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {activeNav === 'subscriptions' ? (
        <div className="rounded-2xl border border-border bg-surface p-6 shadow-surface">
          <h2 className="text-lg font-semibold text-foreground">
            Subscribed Brands, Stores & Home Chefs
          </h2>
          <div className="mt-4 divide-y divide-separator">
            {subscriptions.length === 0 ? (
              <p className="py-4 text-sm text-muted">You are not following any businesses yet.</p>
            ) : (
              subscriptions.map((sub) => (
                <div key={sub.id} className="flex items-center justify-between py-3">
                  <span className="text-sm font-medium text-foreground">
                    {sub.targetType} · {sub.targetId}
                  </span>
                  <Button
                    size="sm"
                    variant="outline"
                    onPress={async () => {
                      setStatusMessage(null);
                      setErrorMessage(null);
                      try {
                        await customerApi.delete(`/subscriptions/customer/follow/${sub.id}`);
                        setStatusMessage('Unsubscribed');
                        await loadData();
                      } catch (err) {
                        setErrorMessage(
                          err instanceof Error ? err.message : 'Failed to unsubscribe',
                        );
                      }
                    }}
                  >
                    Unsubscribe
                  </Button>
                </div>
              ))
            )}
          </div>
        </div>
      ) : null}

      {activeNav === 'orders' ? (
        <div className="flex flex-col gap-4">
          <div className="rounded-2xl border border-border bg-surface p-6 shadow-surface">
            <h2 className="text-lg font-semibold text-foreground">Your Orders</h2>
            <div className="mt-4 divide-y divide-separator">
              {orders.length === 0 ? (
                <p className="py-4 text-sm text-muted">No orders yet.</p>
              ) : (
                orders.map((ord) => (
                  <div key={ord.id} className="flex items-center justify-between gap-3 py-3">
                    <div>
                      <p className="text-sm font-medium text-foreground">
                        {ord.orderNumber} · {ord.storeNameSnapshot}
                      </p>
                      <p className="text-xs text-muted">Status: {ord.status}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold tabular-nums">
                        {formatCurrency(ord.totalAmount, ord.currency)}
                      </span>
                      <Button
                        size="sm"
                        variant="outline"
                        onPress={async () => {
                          setErrorMessage(null);
                          try {
                            const detail = await customerApi.get<WebOrderDetail>(
                              `/orders/${ord.id}`,
                            );
                            setTrackedOrder(detail);
                          } catch (err) {
                            setErrorMessage(
                              err instanceof Error ? err.message : 'Failed to load order details',
                            );
                          }
                        }}
                      >
                        Track
                      </Button>
                      {ord.status === 'delivered' ? (
                        <Button
                          size="sm"
                          variant="secondary"
                          onPress={() => {
                            setReviewOrderId(ord.id);
                            setReviewRating(5);
                            setReviewComment('');
                          }}
                        >
                          Rate ★
                        </Button>
                      ) : null}
                      {['out_for_delivery', 'picked_up'].includes(ord.status) ? (
                        <Button
                          size="sm"
                          variant="primary"
                          onPress={() => {
                            setActiveNav('rides');
                            setStatusMessage(
                              'Delivery + Ride Handoff: Enter your destination to request a ride with your arriving delivery partner.',
                            );
                          }}
                        >
                          Ride Handoff
                        </Button>
                      ) : null}
                      {[
                        'created',
                        'payment_pending',
                        'confirmed',
                        'merchant_accepted',
                        'preparing',
                      ].includes(ord.status) ? (
                        <Button
                          size="sm"
                          variant="danger"
                          onPress={async () => {
                            setStatusMessage(null);
                            setErrorMessage(null);
                            try {
                              await customerApi.post(`/orders/${ord.id}/cancel`, {
                                reason: 'Cancelled by customer',
                              });
                              setStatusMessage(`Order ${ord.orderNumber} cancelled`);
                              await loadData();
                            } catch (err) {
                              setErrorMessage(
                                err instanceof Error ? err.message : 'Failed to cancel order',
                              );
                            }
                          }}
                        >
                          Cancel
                        </Button>
                      ) : null}
                    </div>
                  </div>
                ))
              )}
            </div>
            {hasMoreOrders ? (
              <div className="mt-4">
                <Button
                  size="sm"
                  variant="outline"
                  onPress={async () => {
                    try {
                      const more = await customerApi.get<CustomerOrder[]>(
                        `/orders/mine?limit=20&offset=${orders.length}`,
                      );
                      setOrders((prev) => [...prev, ...more]);
                      setHasMoreOrders(more.length === 20);
                    } catch (err) {
                      setErrorMessage(
                        err instanceof Error ? err.message : 'Failed to load more orders',
                      );
                    }
                  }}
                >
                  Load More
                </Button>
              </div>
            ) : null}
          </div>

          {reviewOrderId ? (
            <div className="rounded-2xl border border-accent/40 bg-surface p-5 shadow-surface">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-semibold text-foreground">Rate Your Delivered Order</h3>
                <Button size="sm" variant="ghost" onPress={() => setReviewOrderId(null)}>
                  Close
                </Button>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {[1, 2, 3, 4, 5].map((star) => (
                  <Button
                    key={star}
                    size="sm"
                    variant={reviewRating === star ? 'primary' : 'outline'}
                    onPress={() => setReviewRating(star)}
                  >
                    {star} ★
                  </Button>
                ))}
              </div>
              <div className="mt-3 flex flex-wrap items-end gap-3">
                <div className="min-w-[220px] flex-1">
                  <AppInput
                    name="reviewComment"
                    label="Feedback (Optional)"
                    placeholder="How was the food, packaging, and delivery?"
                    value={reviewComment}
                    onChange={setReviewComment}
                  />
                </div>
                <AppButton
                  variant="primary"
                  onPress={async () => {
                    try {
                      await customerApi.post(`/orders/${reviewOrderId}/review`, {
                        rating: reviewRating,
                        comment: reviewComment.trim() || undefined,
                      });
                      setStatusMessage('Thank you! Your order review has been submitted.');
                      setReviewOrderId(null);
                    } catch (err) {
                      setErrorMessage(
                        err instanceof Error ? err.message : 'Unable to submit review',
                      );
                    }
                  }}
                >
                  Submit Review
                </AppButton>
              </div>
            </div>
          ) : null}

          {trackedOrder ? (
            <div className="rounded-2xl border border-border bg-surface p-6 shadow-surface">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-foreground">
                  Tracking {trackedOrder.orderNumber} ({trackedOrder.status})
                </h3>
                <Button size="sm" variant="outline" onPress={() => setTrackedOrder(null)}>
                  Close
                </Button>
              </div>
              {trackedOrder.driver ? (
                <p className="mt-2 text-xs text-muted">
                  Driver: {trackedOrder.driver.name}{' '}
                  {trackedOrder.driver.latitude !== null &&
                  trackedOrder.driver.latitude !== undefined &&
                  trackedOrder.driver.longitude !== null &&
                  trackedOrder.driver.longitude !== undefined
                    ? `(${trackedOrder.driver.latitude.toFixed(4)}, ${trackedOrder.driver.longitude.toFixed(4)})`
                    : ''}
                </p>
              ) : null}
              {trackedOrder.status === 'payment_pending' ? (
                <div className="mt-3">
                  <Button
                    size="sm"
                    variant="primary"
                    onPress={async () => {
                      try {
                        await customerApi.post(`/orders/${trackedOrder.id}/payment/initiate`);
                        setStatusMessage('Payment completed');
                        const refreshed = await customerApi.get<WebOrderDetail>(
                          `/orders/${trackedOrder.id}`,
                        );
                        setTrackedOrder(refreshed);
                        await loadData();
                      } catch (err) {
                        setErrorMessage(
                          err instanceof Error ? err.message : 'Payment initiation failed',
                        );
                      }
                    }}
                  >
                    Complete Payment
                  </Button>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {activeNav === 'bundle' ? (
        <SmartBundlePanel
          nearbyStores={nearbyStores}
          addresses={addresses}
          onBundleCreated={async () => {
            await loadData();
            setActiveNav('orders');
          }}
        />
      ) : null}

      {activeNav === 'parcel' ? <ParcelPorterPanel /> : null}

      {activeNav === 'rides' ? (
        <Card className="rounded-3xl border border-border bg-surface p-2 shadow-surface sm:p-4">
          <Card.Header>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <Card.Title className="text-xl font-bold">
                  Book a Ride (Uber / Rapido Style) + Pit-Stop
                </Card.Title>
                <p className="mt-1 text-xs text-muted">
                  Compare Bike, Auto, Mini &amp; Sedan fares live on the map — or add a 3-min
                  on-route store pit-stop with ₹0 delivery fee.
                </p>
              </div>
            </div>
          </Card.Header>
          <Card.Content className="space-y-4">
            <Form onSubmit={handleEstimateRide} className="grid items-end gap-3 sm:grid-cols-3">
              <AppInput
                name="pickupAddress"
                label="Pickup Location"
                placeholder="Enter pickup or 'Current Location'"
                isRequired
                value={pickupAddress}
                onChange={setPickupAddress}
              />
              <AppInput
                name="dropoffAddress"
                label="Dropoff Destination"
                placeholder="Where are you heading?"
                isRequired
                value={dropoffAddress}
                onChange={setDropoffAddress}
              />
              <AppButton type="submit" variant="primary" className="w-full">
                Get Fare Estimates
              </AppButton>
            </Form>

            {nearbyStores.length > 0 ? (
              <div className="rounded-2xl border border-accent/30 bg-accent/5 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-foreground">
                      AllGo Innovation: Add a 3-Minute Ride Pit-Stop (₹0 Delivery Fee)
                    </p>
                    <p className="text-[11px] text-muted">
                      Pick a nearby store or cafe along your route so your order is ready when your
                      ride pulls up.
                    </p>
                  </div>
                  {pitStopStoreId ? (
                    <Button size="sm" variant="ghost" onPress={() => setPitStopStoreId('')}>
                      Clear Pit-Stop
                    </Button>
                  ) : null}
                </div>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {nearbyStores.slice(0, 5).map((store) => (
                    <Button
                      key={store.storeId}
                      size="sm"
                      variant={pitStopStoreId === store.storeId ? 'primary' : 'outline'}
                      onPress={() =>
                        setPitStopStoreId((prev) => (prev === store.storeId ? '' : store.storeId))
                      }
                    >
                      {store.storeName} ({formatDistanceKm(store.distanceKm)})
                    </Button>
                  ))}
                </div>
              </div>
            ) : null}

            {lat !== null && lon !== null && dropoffCoords ? (
              <MapPreview
                pickup={{ latitude: lat, longitude: lon }}
                dropoff={dropoffCoords}
                pickupLabel={pickupAddress || 'Pickup'}
                dropoffLabel={dropoffAddress || 'Dropoff'}
                label="Live Ride Route"
              />
            ) : null}

            {fareEstimates.length > 0 ? (
              <div className="mt-5 grid gap-3 sm:grid-cols-3">
                {fareEstimates.map((est) => (
                  <Card
                    key={est.categoryId}
                    variant="secondary"
                    className="border border-border p-4"
                  >
                    <Card.Header className="p-0 pb-2">
                      <Card.Title className="text-base font-semibold">
                        {est.categoryName}
                      </Card.Title>
                      <Card.Description className="text-xs text-muted">
                        {formatDistanceKm(est.distanceKm)} · ~{est.estimatedDurationMin} min
                      </Card.Description>
                    </Card.Header>
                    <Card.Content className="p-0">
                      <p className="text-lg font-semibold text-foreground tabular-nums">
                        {formatCurrency(est.totalFare, est.currency)}
                      </p>
                      <AppButton
                        size="sm"
                        variant="primary"
                        className="mt-3 w-full"
                        onPress={() => handleRequestRide(est.categoryId)}
                      >
                        Request {est.categoryName}
                      </AppButton>
                    </Card.Content>
                  </Card>
                ))}
              </div>
            ) : null}
          </Card.Content>
        </Card>
      ) : null}

      {activeNav === 'rides' ? (
        <div className="mt-5">
          <CustomerMyRidesPanel refreshSignal={ridesRefreshTick} />
        </div>
      ) : null}

      {activeNav === 'addresses' ? (
        <CustomerAddressesPanel addresses={addresses} onChanged={loadData} />
      ) : null}

      {activeNav === 'notifications' ? <CustomerNotificationsPanel /> : null}

      {activeNav === 'devices' ? (
        <DeviceSessionsPanel
          sessions={sessions}
          onRevokeSession={async (sessionId) => {
            setStatusMessage(null);
            setErrorMessage(null);
            try {
              await customerApi.delete(`/devices/sessions/${sessionId}`);
              setStatusMessage('Device session revoked');
              await loadData();
            } catch (err) {
              setErrorMessage(err instanceof Error ? err.message : 'Failed to revoke session');
            }
          }}
          onRevokeOtherSessions={async () => {
            setStatusMessage(null);
            setErrorMessage(null);
            try {
              await customerApi.post('/devices/sessions/revoke-others');
              setStatusMessage('Other sessions revoked');
              await loadData();
            } catch (err) {
              setErrorMessage(
                err instanceof Error ? err.message : 'Failed to revoke other sessions',
              );
            }
          }}
        />
      ) : null}
    </AppShell>
  );
}
