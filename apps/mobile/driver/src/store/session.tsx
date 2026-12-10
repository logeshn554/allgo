import {
  createContext,
  useCallback,
  useContext,
  useState,
  type ReactNode,
} from 'react';
import { APP_IDS } from '@org/constants';
import {
  performSafeSignOut,
  resolveBootRoute,
  type BootRouteResult,
} from '@org/auth/mobile-gate';
import type { AuthenticatedIdentity } from '@org/types';
import { mobileDriverApi, mobileDriverAuthClient } from '../lib/auth';

interface SessionContextValue {
  identity: AuthenticatedIdentity | null;
  isLoading: boolean;
  bootstrap: () => Promise<BootRouteResult>;
  refreshIdentity: () => Promise<AuthenticatedIdentity | null>;
  signOut: () => Promise<void>;
}

const ACTIVE_DELIVERY_STATUSES = new Set(['accepted', 'arrived_at_merchant', 'picked_up', 'arrived_at_customer']);

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [identity, setIdentity] = useState<AuthenticatedIdentity | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const bootstrap = useCallback(async (): Promise<BootRouteResult> => {
    setIsLoading(true);
    try {
      const result = await resolveBootRoute({
        appId: APP_IDS.DRIVER,
        authClient: mobileDriverAuthClient,
        apiClient: mobileDriverApi,
        getCrashRecoveryRoute: async () => {
          try {
            const [jobs, rideState] = await Promise.all([
              mobileDriverApi
                .request<Array<{ id: string; status: string }>>('/partners/deliveries/active')
                .catch(() => []),
              mobileDriverApi
                .request<{ activeTrip: { id: string } | null }>('/rides/partner/active')
                .catch(() => ({ activeTrip: null })),
            ]);
            const active = jobs.find((j) => ACTIVE_DELIVERY_STATUSES.has(j.status));
            if (active) return `/delivery/${active.id}`;
            if (rideState?.activeTrip?.id) return '/rides';
            return null;
          } catch {
            return null;
          }
        },
      });
      setIdentity(result.identity);
      return result;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const refreshIdentity = useCallback(async (): Promise<AuthenticatedIdentity | null> => {
    try {
      const me = await mobileDriverApi.getMe();
      setIdentity(me);
      return me;
    } catch {
      setIdentity(null);
      return null;
    }
  }, []);

  const signOut = useCallback(async () => {
    await performSafeSignOut({
      authClient: mobileDriverAuthClient,
      userId: identity?.userId ?? null,
    });
    setIdentity(null);
  }, [identity?.userId]);

  return (
    <SessionContext.Provider
      value={{
        identity,
        isLoading,
        bootstrap,
        refreshIdentity,
        signOut,
      }}
    >
      {children}
    </SessionContext.Provider>
  );
}

export function useSession(): SessionContextValue {
  const ctx = useContext(SessionContext);
  if (!ctx) {
    throw new Error('useSession must be used within SessionProvider');
  }
  return ctx;
}
