import { createAllGoAuthClient, createApiClient } from '@allgo/api-client';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';

const client = createApiClient({
  baseUrl: API_BASE,
  role: 'MERCHANT',
  client: 'web',
  appId: 'merchant',
  credentials: 'include',
});

const authClient = createAllGoAuthClient(client, {
  baseUrl: API_BASE,
  appId: 'merchant',
  platform: 'WEB',
});

export const merchantApi = {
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

  // Dashboard & Orders
  getProfile: () => client.get<any>('/v1/merchants/profile'),
  updateChannelProfile: (payload: {
    handle?: string;
    brandTagline?: string;
    description?: string;
    logoUrl?: string;
    bannerUrl?: string;
    websiteUrl?: string;
    categoryTags?: string[];
  }) => client.patch<any>('/v1/merchants/channel', payload),
  checkHandleAvailability: (handle: string) =>
    client.get<{ available: boolean; normalized: string; reason?: string }>(
      `/v1/users/handle/available?handle=${encodeURIComponent(handle)}`,
    ),
  getDashboard: () => client.get<any>('/v1/merchants/dashboard'),
  listOrders: (status?: string) => {
    const q = status && status !== 'ALL' ? `?status=${encodeURIComponent(status)}` : '';
    return client.get<any[]>(`/v1/merchants/orders${q}`);
  },
  acceptOrder: (subOrderId: string, prepTimeMinutes = 20) =>
    client.post<any>(`/v1/merchants/orders/${encodeURIComponent(subOrderId)}/accept`, {
      prepTimeMinutes,
    }),
  markPreparing: (subOrderId: string) =>
    client.post<any>(`/v1/merchants/orders/${encodeURIComponent(subOrderId)}/preparing`, {}),
  markReady: (subOrderId: string) =>
    client.post<any>(`/v1/merchants/orders/${encodeURIComponent(subOrderId)}/ready`, {}),
  rejectOrder: (subOrderId: string, reason: string) =>
    client.post<any>(`/v1/merchants/orders/${encodeURIComponent(subOrderId)}/reject`, { reason }),
  updateOutletStatus: (outletId: string, isOpen: boolean) =>
    client.patch<any>(`/v1/merchants/outlets/${encodeURIComponent(outletId)}/status`, { isOpen }),
  proposeSubstitution: (subOrderId: string, payload: any) =>
    client.post<any>(
      `/v1/orders/sub-orders/${encodeURIComponent(subOrderId)}/substitutions`,
      payload,
    ),

  // Catalog & CSV
  listProducts: () => client.get<any[]>('/v1/merchants/products'),
  createProduct: (outletId: string, payload: any) =>
    client.post<any>(`/v1/merchants/outlets/${encodeURIComponent(outletId)}/products`, payload),
  toggleStock: (itemId: string, isInStock: boolean) =>
    client.patch<any>(`/v1/merchants/inventory/${encodeURIComponent(itemId)}`, { isInStock }),
  uploadBulkCsv: (outletId: string, csvContent: string) =>
    client.post<any>(`/v1/merchants/outlets/${encodeURIComponent(outletId)}/catalog/bulk-csv`, {
      csvContent,
    }),

  // Hours & Closures
  getHours: (outletId: string) =>
    client.get<any[]>(`/v1/merchants/outlets/${encodeURIComponent(outletId)}/hours`),
  toggleTemporaryClosure: (outletId: string, isTemporarilyClosed: boolean, reason?: string) =>
    client.post<any>(`/v1/merchants/outlets/${encodeURIComponent(outletId)}/temporary-closure`, {
      isTemporarilyClosed,
      temporaryClosureReason: reason,
    }),

  // Finance
  getEarnings: () => client.get<any>('/v1/merchants/earnings'),
  getPayouts: () => client.get<any[]>('/v1/merchants/payouts'),
};
