import {
  createApiClient,
  getCookie,
  getOrCreateWebDeviceId,
  safeFetchJson,
  sanitizeApiErrorMessage,
} from '@allgo/api-client';
import { validateAdminEnv } from '@allgo/env';

const adminEnv = validateAdminEnv({
  NODE_ENV: process.env.NODE_ENV,
  NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL || 'https://allgo-api.onrender.com',
});

export const API_BASE = adminEnv.NEXT_PUBLIC_API_URL;

export { getCookie, safeFetchJson, sanitizeApiErrorMessage };

export function getAdminHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-AllGo-Role': 'ADMIN',
    'X-AllGo-Client': 'web',
    'X-AllGo-App': 'admin',
  };
  if (typeof window !== 'undefined') {
    headers['X-AllGo-Device-Id'] = getOrCreateWebDeviceId();
    const csrf = getCookie('allgo_csrf_token');
    if (csrf) {
      headers['X-AllGo-CSRF'] = csrf;
    }
  }
  return headers;
}

const adminClient = createApiClient({
  baseUrl: API_BASE,
  role: 'ADMIN',
  client: 'web',
  appId: 'admin',
  credentials: 'include',
});

export async function adminFetch<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  return adminClient.request<T>(endpoint, options);
}
