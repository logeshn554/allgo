import { createAuthClient } from 'better-auth/react';
import { adminClient, organizationClient, phoneNumberClient } from 'better-auth/client/plugins';
import {
  ACCOUNT_STATUSES,
  VERIFICATION_STATUSES,
  type AppId,
} from '@org/constants';
import type { AuthenticatedIdentity } from '@org/types';

export interface AuthStorage {
  getItem(key: string): Promise<string | null> | string | null;
  setItem(key: string, value: string): Promise<void> | void;
  removeItem(key: string): Promise<void> | void;
}

function createDefaultAuthStorage(): AuthStorage {
  const memory = new Map<string, string>();
  const hasLocalStorage =
    typeof globalThis !== 'undefined' &&
    'localStorage' in globalThis &&
    globalThis.localStorage != null;

  return {
    getItem(key: string) {
      if (hasLocalStorage) {
        try {
          return globalThis.localStorage.getItem(key);
        } catch {
          return memory.get(key) ?? null;
        }
      }
      return memory.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      memory.set(key, value);
      if (hasLocalStorage) {
        try {
          globalThis.localStorage.setItem(key, value);
        } catch {
          // ignore storage quota / private mode errors
        }
      }
    },
    removeItem(key: string) {
      memory.delete(key);
      if (hasLocalStorage) {
        try {
          globalThis.localStorage.removeItem(key);
        } catch {
          // ignore
        }
      }
    },
  };
}

function generateDeviceId(): string {
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID();
  }
  return `dev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export interface CreateAppAuthClientOptions {
  baseURL: string;
  appId: AppId;
  appVersion?: string;
  storage?: AuthStorage;
}

export function createAppAuthClient(options: CreateAppAuthClientOptions) {
  const storage = options.storage ?? createDefaultAuthStorage();
  const tokenKey = `allgo_auth_token_${options.appId}`;
  const deviceIdKey = `allgo_device_id_${options.appId}`;

  let cachedToken: string | null | undefined;
  let cachedDeviceId: string | null = null;

  // Eagerly resolve or generate a persistent device ID
  const initialDeviceId = storage.getItem(deviceIdKey);
  if (typeof initialDeviceId === 'string' && initialDeviceId.length > 0) {
    cachedDeviceId = initialDeviceId;
  } else if (initialDeviceId instanceof Promise) {
    void initialDeviceId.then((resolved) => {
      if (resolved) {
        cachedDeviceId = resolved;
      } else {
        const nextId = generateDeviceId();
        cachedDeviceId = nextId;
        void storage.setItem(deviceIdKey, nextId);
      }
    });
  } else {
    const nextId = generateDeviceId();
    cachedDeviceId = nextId;
    void storage.setItem(deviceIdKey, nextId);
  }

  function getDeviceId(): string | null {
    if (!cachedDeviceId) {
      cachedDeviceId = generateDeviceId();
      void storage.setItem(deviceIdKey, cachedDeviceId);
    }
    return cachedDeviceId;
  }

  async function getToken(): Promise<string | null> {
    if (cachedToken !== undefined) {
      return cachedToken;
    }
    const stored = await storage.getItem(tokenKey);
    cachedToken = stored ?? null;
    return cachedToken;
  }

  async function setToken(token: string): Promise<void> {
    cachedToken = token;
    await storage.setItem(tokenKey, token);
  }

  async function clearToken(): Promise<void> {
    cachedToken = null;
    await storage.removeItem(tokenKey);
  }

  const client = createAuthClient({
    baseURL: options.baseURL,
    basePath: '/api/auth',
    fetchOptions: {
      credentials: 'include',
      headers: {
        'x-app-id': options.appId,
        ...(options.appVersion ? { 'x-app-version': options.appVersion } : {}),
        ...(getDeviceId() ? { 'x-device-id': getDeviceId()! } : {}),
      },
      auth: {
        type: 'Bearer',
        token: async () => (await getToken()) ?? undefined,
      },
      onSuccess: async (ctx) => {
        const url = String(ctx.request?.url ?? '');
        if (url.includes('/sign-out')) {
          await clearToken();
          return;
        }
        const headerToken = ctx.response?.headers?.get('set-auth-token');
        const data = ctx.data as
          | { token?: string; session?: { token?: string } }
          | null
          | undefined;
        const bodyToken = data?.token ?? data?.session?.token;
        const token = headerToken || bodyToken;
        if (token) {
          await setToken(token);
        }
      },
    },
    plugins: [phoneNumberClient(), adminClient(), organizationClient()],
  });

  return Object.assign(client, {
    getToken,
    setToken,
    clearToken,
    getDeviceId,
  });
}

export type AppAuthClient = ReturnType<typeof createAppAuthClient>;

export type MobileAppId = 'customer' | 'merchant' | 'driver';

export type IdentityRouteState =
  | 'login'
  | 'onboarding'
  | 'pending_verification'
  | 'rejected'
  | 'suspended'
  | 'home';

export function resolveIdentityRoute(
  identity: AuthenticatedIdentity | null | undefined,
  appId: MobileAppId,
): IdentityRouteState {
  if (!identity) {
    return 'login';
  }
  if (identity.banned) {
    return 'suspended';
  }

  const access = identity.appAccess.find((a) => a.appId === appId);
  if (
    access?.status === ACCOUNT_STATUSES.SUSPENDED ||
    access?.status === ACCOUNT_STATUSES.DEACTIVATED
  ) {
    return 'suspended';
  }

  if (appId === 'customer') {
    if (
      identity.customerProfile?.status === ACCOUNT_STATUSES.SUSPENDED ||
      identity.customerProfile?.status === ACCOUNT_STATUSES.DEACTIVATED
    ) {
      return 'suspended';
    }
    if (!identity.customerProfile || !access?.onboardingCompleted) {
      return 'onboarding';
    }
    return 'home';
  }

  if (appId === 'merchant') {
    const primaryMembership = identity.merchantMemberships[0];
    if (!primaryMembership || !access?.onboardingCompleted) {
      return 'onboarding';
    }
    if (
      primaryMembership.status === ACCOUNT_STATUSES.SUSPENDED ||
      primaryMembership.status === ACCOUNT_STATUSES.DEACTIVATED
    ) {
      return 'suspended';
    }
    switch (primaryMembership.verificationStatus) {
      case VERIFICATION_STATUSES.APPROVED:
        return 'home';
      case VERIFICATION_STATUSES.REJECTED:
        return 'rejected';
      case VERIFICATION_STATUSES.SUSPENDED:
        return 'suspended';
      case VERIFICATION_STATUSES.PENDING:
      case VERIFICATION_STATUSES.UNDER_REVIEW:
      default:
        return 'pending_verification';
    }
  }

  const partner = identity.mobilityPartner;
  if (!partner || !access?.onboardingCompleted) {
    return 'onboarding';
  }
  switch (partner.verificationStatus) {
    case VERIFICATION_STATUSES.APPROVED:
      return 'home';
    case VERIFICATION_STATUSES.REJECTED:
      return 'rejected';
    case VERIFICATION_STATUSES.SUSPENDED:
      return 'suspended';
    case VERIFICATION_STATUSES.PENDING:
    case VERIFICATION_STATUSES.UNDER_REVIEW:
    default:
      return 'pending_verification';
  }
}
