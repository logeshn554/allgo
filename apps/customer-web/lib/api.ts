import { createAllGoAuthClient, createApiClient } from '@allgo/api-client';

export const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';

const client = createApiClient({
  baseUrl: API_BASE,
  role: 'CUSTOMER',
  client: 'web',
  appId: 'customer',
  credentials: 'include',
});

const authClient = createAllGoAuthClient(client, {
  baseUrl: API_BASE,
  appId: 'customer',
  platform: 'WEB',
});

export function notifyCartUpdated() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('allgo:cart-updated'));
  }
}

export function notifyAddressUpdated() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('allgo:address-updated'));
  }
}

export function notifySubscriptionsUpdated() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('allgo:subscriptions-updated'));
  }
}

const VERTICAL_TO_MERCHANT_TYPES: Record<string, string[]> = {
  FOOD: ['RESTAURANT', 'CLOUD_KITCHEN'],
  GROCERY: ['GROCERY_STORE', 'DARK_STORE'],
  HOME_MADE: ['HOME_SELLER'],
};

export function inferVerticalFromMerchantType(merchantType?: string | null): string {
  const m = String(merchantType || '').toUpperCase();
  if (m === 'GROCERY_STORE' || m === 'DARK_STORE' || m === 'GROCERY') return 'GROCERY';
  if (m === 'HOME_SELLER' || m === 'HOME_MADE') return 'HOME_MADE';
  return 'FOOD';
}

export interface AddToCartOptions {
  variantId?: string;
  selectedOptions?: Array<{
    groupId: string;
    groupName: string;
    optionId: string;
    optionName: string;
    priceInr: number;
  }>;
  specialInstructions?: string;
  replaceCartIfDifferentOutlet?: boolean;
}

export const customerApi = {
  // Auth
  sendOtp: (phone: string) => authClient.sendPhoneOtp(phone),
  verifyOtp: (phone: string, code: string) => authClient.verifyPhoneOtp(phone, code),
  getMe: () => authClient.getMe(),
  logout: () => authClient.logout(),
  listSessions: () => authClient.listSessions(),
  trustDevice: (deviceId: string) => authClient.trustDevice(deviceId),
  untrustDevice: (deviceId: string) => authClient.untrustDevice(deviceId),
  revokeSession: (deviceId: string) => authClient.revokeSession(deviceId),
  revokeOtherSessions: () => authClient.revokeOtherSessions(),
  getSecurityEvents: (limit = 20) => authClient.getSecurityEvents(limit),
  updateProfile: (payload: {
    fullName?: string;
    handle?: string;
    bio?: string;
    avatarUrl?: string;
    bannerUrl?: string;
    isPublicProfile?: boolean;
    email?: string;
    defaultLanguage?: string;
  }) => client.patch<any>('/v1/users/profile', payload),
  checkHandleAvailability: (handle: string, excludeUserId?: string) => {
    const qs = new URLSearchParams({ handle });
    if (excludeUserId) qs.set('excludeUserId', excludeUserId);
    return client.get<{ available: boolean; normalized: string; reason?: string }>(
      `/v1/users/handle/available?${qs.toString()}`,
    );
  },
  getPublicUserProfile: (handle: string) =>
    client.get<any>(`/v1/users/public/${encodeURIComponent(handle)}`),

  // Discovery & Catalog
  listOutlets: async (verticalType?: string) => {
    const all = await client.get<any[]>('/v1/customer/outlets');
    const list = Array.isArray(all) ? all : [];
    const normalized = list.map((o) => ({
      ...o,
      verticalType: o.verticalType || inferVerticalFromMerchantType(o.merchantType),
    }));
    if (!verticalType || verticalType === 'ALL') {
      return normalized;
    }
    const allowedMerchantTypes = VERTICAL_TO_MERCHANT_TYPES[verticalType];
    if (!allowedMerchantTypes) return normalized;
    return normalized.filter(
      (o) =>
        allowedMerchantTypes.includes(String(o.merchantType || '').toUpperCase()) ||
        o.verticalType === verticalType,
    );
  },
  searchDiscovery: (
    q: string,
    verticalType?: string,
    filters?: {
      isVeg?: boolean;
      openNow?: boolean;
      minPrice?: number;
      maxPrice?: number;
      sortBy?: string;
      page?: number;
      limit?: number;
    },
  ) => {
    const params = new URLSearchParams({ q });
    if (verticalType && verticalType !== 'ALL') params.set('verticalType', verticalType);
    if (filters?.isVeg) params.set('isVeg', 'true');
    if (filters?.openNow) params.set('openNow', 'true');
    if (filters?.minPrice !== undefined) params.set('minPrice', String(filters.minPrice));
    if (filters?.maxPrice !== undefined) params.set('maxPrice', String(filters.maxPrice));
    if (filters?.sortBy) params.set('sortBy', filters.sortBy);
    if (filters?.page) params.set('page', String(filters.page));
    if (filters?.limit) params.set('limit', String(filters.limit));
    return client.get<any>(`/v1/discovery/search?${params.toString()}`);
  },
  getSearchSuggestions: (q: string, verticalType?: string) => {
    const params = new URLSearchParams({ q, limit: '8' });
    if (verticalType && verticalType !== 'ALL') params.set('verticalType', verticalType);
    return client.get<any>(`/v1/discovery/suggestions?${params.toString()}`);
  },
  getDiscoveryCategories: (verticalType?: string) => {
    const params = new URLSearchParams();
    if (verticalType && verticalType !== 'ALL') params.set('verticalType', verticalType);
    const qs = params.toString();
    return client.get<any[]>(`/v1/discovery/categories${qs ? `?${qs}` : ''}`);
  },
  getOutletDetails: (outletId: string) =>
    client.get<any>(`/v1/customer/outlets/${encodeURIComponent(outletId)}`),
  getOutletCategories: (outletId: string) =>
    client.get<any[]>(`/v1/customer/outlets/${encodeURIComponent(outletId)}/categories`),
  getOutletProducts: (outletId: string) =>
    client.get<any>(`/v1/customer/outlets/${encodeURIComponent(outletId)}/products`),
  getProductDetails: (productId: string, outletId?: string) => {
    const qs = outletId ? `?outletId=${encodeURIComponent(outletId)}` : '';
    return client.get<any>(`/v1/customer/products/${encodeURIComponent(productId)}${qs}`);
  },

  // Favorites & Recently Viewed
  getFavorites: () => client.get<any[]>('/v1/discovery/favorites'),
  toggleFavorite: (outletId: string) =>
    client.post<{ isFavorite: boolean }>(
      `/v1/discovery/favorites/${encodeURIComponent(outletId)}`,
      {},
    ),
  getRecentlyViewed: () => client.get<any[]>('/v1/discovery/recently-viewed'),
  recordStoreView: (outletId: string) =>
    client.post<{ success: boolean }>(
      `/v1/discovery/recently-viewed/${encodeURIComponent(outletId)}`,
      {},
    ),

  // Handles, Brand Channels & YouTube-Style Subscriptions
  resolveHandle: (handle: string) =>
    client.get<{
      type: 'BRAND' | 'OUTLET' | 'USER';
      id: string;
      handle: string;
      name: string;
      avatarUrl?: string | null;
      isVerified?: boolean;
      subscriberCount?: number;
      isPublicProfile?: boolean;
    }>(`/v1/discovery/resolve/${encodeURIComponent(handle)}`),
  getChannelByHandle: (handle: string) =>
    client.get<any>(`/v1/discovery/channels/${encodeURIComponent(handle)}`),
  listSubscriptions: () => client.get<any[]>('/v1/discovery/subscriptions'),
  getSubscriptionsFeed: (params?: {
    channelId?: string;
    verticalType?: string;
    limit?: number;
  }) => {
    const qs = new URLSearchParams();
    if (params?.channelId) qs.set('channelId', params.channelId);
    if (params?.verticalType) qs.set('verticalType', params.verticalType);
    if (params?.limit) qs.set('limit', String(params.limit));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return client.get<{ items: any[] }>(`/v1/discovery/subscriptions/feed${suffix}`);
  },
  subscribeToChannel: async (payload: {
    targetType: 'MERCHANT' | 'OUTLET';
    targetId: string;
    notificationLevel?: 'ALL' | 'OFFERS' | 'NONE';
  }) => {
    const res = await client.post<any>('/v1/discovery/subscriptions', payload);
    notifySubscriptionsUpdated();
    return res;
  },
  unsubscribeFromChannel: async (targetId: string) => {
    const res = await client.delete<any>(
      `/v1/discovery/subscriptions/${encodeURIComponent(targetId)}`,
    );
    notifySubscriptionsUpdated();
    return res;
  },
  updateSubscriptionNotifications: async (
    targetId: string,
    notificationLevel: 'ALL' | 'OFFERS' | 'NONE',
  ) => {
    const res = await client.patch<any>(
      `/v1/discovery/subscriptions/${encodeURIComponent(targetId)}/notifications`,
      { notificationLevel },
    );
    notifySubscriptionsUpdated();
    return res;
  },

  // Cart & Checkout
  getCart: () => client.get<any>('/v1/cart'),
  addToCart: async (outletId: string, itemId: string, quantity = 1, options?: AddToCartOptions) => {
    const res = await client.post<any>('/v1/cart/items', {
      outletId,
      itemId,
      quantity,
      variantId: options?.variantId,
      selectedOptions: options?.selectedOptions,
      specialInstructions: options?.specialInstructions,
      replaceCartIfDifferentOutlet: options?.replaceCartIfDifferentOutlet,
    });
    notifyCartUpdated();
    return res;
  },
  updateCartItem: async (cartItemId: string, quantity: number) => {
    const res = await client.put<any>(`/v1/cart/items/${encodeURIComponent(cartItemId)}`, {
      quantity,
    });
    notifyCartUpdated();
    return res;
  },
  removeCartItem: async (cartItemId: string) => {
    const res = await client.delete<any>(`/v1/cart/items/${encodeURIComponent(cartItemId)}`);
    notifyCartUpdated();
    return res;
  },
  clearCart: async () => {
    const res = await client.delete<any>('/v1/cart');
    notifyCartUpdated();
    return res;
  },
  getEligiblePromotions: () => client.get<any[]>('/v1/checkout/promotions'),
  getCheckoutEstimate: (payload: {
    deliveryAddressId?: string;
    dropoffLocation?: { latitude: number; longitude: number };
    couponCode?: string;
  }) => client.post<any>('/v1/checkout/estimate', payload),
  placeOrder: async (payload: {
    deliveryAddressId: string;
    paymentMethod: 'COD' | 'UPI' | 'CARD' | 'NETBANKING' | 'WALLET';
    couponCode?: string;
    deliveryInstructions?: string;
    customerNotes?: string;
    idempotencyKey?: string;
  }) => {
    const res = await client.post<any>('/v1/checkout/place-order', payload);
    notifyCartUpdated();
    return res;
  },

  // Addresses & Orders
  listAddresses: () => client.get<any[]>('/v1/addresses'),
  createAddress: async (payload: any) => {
    const res = await client.post<any>('/v1/addresses', payload);
    notifyAddressUpdated();
    return res;
  },
  setDefaultAddress: async (id: string) => {
    const res = await client.patch<any>(`/v1/addresses/${encodeURIComponent(id)}/default`, {});
    notifyAddressUpdated();
    return res;
  },
  deleteAddress: async (id: string) => {
    const res = await client.delete<any>(`/v1/addresses/${encodeURIComponent(id)}`);
    notifyAddressUpdated();
    return res;
  },
  listOrders: () => client.get<any[]>('/v1/orders'),
  getOrderDetail: (id: string) => client.get<any>(`/v1/orders/${encodeURIComponent(id)}`),
  cancelOrder: (id: string, reason: string) =>
    client.post<any>(`/v1/orders/${encodeURIComponent(id)}/cancel`, { reason }),
  getOrderInvoice: (id: string) => client.get<any>(`/v1/orders/${encodeURIComponent(id)}/invoice`),

  // Rides
  estimateRideFare: (payload: {
    pickupLocation: { latitude: number; longitude: number };
    dropoffLocation: { latitude: number; longitude: number };
    stateCode?: string;
  }) => client.post<any[]>('/v1/rides/fare-estimate', { stateCode: 'TN', ...payload }),
  bookRide: (payload: {
    vehicleCategory: string;
    pickupLocation: { latitude: number; longitude: number };
    pickupAddress: string;
    dropoffLocation: { latitude: number; longitude: number };
    dropoffAddress: string;
    paymentMethod?: 'ONLINE' | 'WALLET' | 'CASH';
    specialInstructions?: string;
    stateCode?: string;
  }) => client.post<any>('/v1/rides/book', { stateCode: 'TN', ...payload }),
  listRides: () => client.get<any[]>('/v1/rides'),
  getRide: (rideId: string) => client.get<any>(`/v1/rides/${encodeURIComponent(rideId)}`),
  cancelRide: (rideId: string, reason: string) =>
    client.post<any>(`/v1/rides/${encodeURIComponent(rideId)}/cancel`, { reason }),

  // Maps & Geolocation helpers (authenticated)
  searchPlaces: (input: string, lat?: number, lng?: number) => {
    const params = new URLSearchParams({ input });
    if (lat !== undefined && lng !== undefined) {
      params.set('lat', String(lat));
      params.set('lng', String(lng));
    }
    return client.get<any[]>(`/v1/maps/places?${params.toString()}`);
  },
  geocodeAddress: (address: string) =>
    client.get<any>(`/v1/maps/geocode?address=${encodeURIComponent(address)}`),
  reverseGeocode: (lat: number, lng: number) =>
    client.get<any>(`/v1/maps/reverse-geocode?lat=${lat}&lng=${lng}`),
};
