import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { APP_IDS } from '@org/constants';
import { performSafeSignOut, resolveBootRoute, type BootRouteResult } from '@org/auth/mobile-gate';
import type { AuthenticatedIdentity } from '@org/types';
import { mobileCustomerApi, mobileCustomerAuthClient } from '../lib/auth';
import {
  createCanonicalCartController,
  createInitialCanonicalCartState,
  type CanonicalCartLineItem,
  type CanonicalCartState,
  type CanonicalStoreCart,
  type CartOrderType,
} from './canonical-cart';

export type { CanonicalCartLineItem, CanonicalStoreCart, CartOrderType };

interface SessionContextValue {
  identity: AuthenticatedIdentity | null;
  isLoading: boolean;
  bootstrap: () => Promise<BootRouteResult>;
  refreshIdentity: () => Promise<AuthenticatedIdentity | null>;
  signOut: () => Promise<void>;
  cartsByStore: Record<string, CanonicalStoreCart>;
  activeCartStoreId: string | null;
  activeCart: CanonicalStoreCart | null;
  cartLoading: boolean;
  cartMutatingByKey: Record<string, boolean>;
  cartError: string | null;
  loadAllCarts: () => Promise<Record<string, CanonicalStoreCart>>;
  loadStoreCart: (storeId: string, storeNameHint?: string) => Promise<CanonicalStoreCart | null>;
  setActiveCartStore: (storeId: string | null) => void;
  addItemToCart: (input: {
    storeId: string;
    storeName?: string;
    catalogItemId: string;
    variantId?: string | null;
    name: string;
    itemType?: CartOrderType;
    delta?: number;
    notes?: string;
  }) => Promise<CanonicalCartLineItem>;
  updateLineQuantity: (input: {
    storeId: string;
    lineItemId: string;
    quantity: number;
    notes?: string;
  }) => Promise<CanonicalCartLineItem | null>;
  removeLineItem: (input: { storeId: string; lineItemId: string }) => Promise<void>;
  clearStoreCart: (storeId: string) => Promise<void>;
  clearCachedStoreCart: (storeId: string) => void;
  runWithStoreOrderLock: <T>(storeIds: string[], task: () => Promise<T>) => Promise<T>;
}

const ACTIVE_ORDER_STATUSES = new Set([
  'confirmed',
  'merchant_accepted',
  'preparing',
  'ready_for_pickup',
  'partner_assigned',
  'picked_up',
  'in_transit',
]);

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [identity, setIdentity] = useState<AuthenticatedIdentity | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [cartState, setCartState] = useState<CanonicalCartState>(createInitialCanonicalCartState);
  const cartStateRef = useRef(cartState);
  cartStateRef.current = cartState;

  const updateCartState = useCallback(
    (updater: (prev: CanonicalCartState) => CanonicalCartState) => {
      setCartState((prev) => {
        const next = updater(prev);
        cartStateRef.current = next;
        return next;
      });
    },
    [],
  );

  const cartController = useMemo(
    () =>
      createCanonicalCartController(mobileCustomerApi, () => cartStateRef.current, updateCartState),
    [updateCartState],
  );

  const bootstrap = useCallback(async (): Promise<BootRouteResult> => {
    setIsLoading(true);
    try {
      const result = await resolveBootRoute({
        appId: APP_IDS.CUSTOMER,
        authClient: mobileCustomerAuthClient,
        apiClient: mobileCustomerApi,
        getCrashRecoveryRoute: async () => {
          try {
            const orders =
              await mobileCustomerApi.request<Array<{ id: string; status: string }>>(
                '/orders/mine',
              );
            const active = orders.find((o) => ACTIVE_ORDER_STATUSES.has(o.status));
            return active ? `/orders/${active.id}` : null;
          } catch {
            return null;
          }
        },
      });
      setIdentity(result.identity);
      if (result.identity?.customerProfile) {
        const installationId =
          mobileCustomerAuthClient.getDeviceId() ?? `customer-${result.identity.userId}`;
        void mobileCustomerApi
          .request('/devices/push-token', {
            method: 'POST',
            body: JSON.stringify({
              installationId,
              appId: APP_IDS.CUSTOMER,
              platform: 'expo',
              token: `expo_customer_${result.identity.userId}`,
            }),
          })
          .catch(() => undefined);
        void cartController.loadAllCarts().catch(() => undefined);
      }
      return result;
    } finally {
      setIsLoading(false);
    }
  }, [cartController]);

  const refreshIdentity = useCallback(async (): Promise<AuthenticatedIdentity | null> => {
    try {
      const me = await mobileCustomerApi.getMe();
      setIdentity(me);
      return me;
    } catch {
      setIdentity(null);
      return null;
    }
  }, []);

  const signOut = useCallback(async () => {
    await performSafeSignOut({
      authClient: mobileCustomerAuthClient,
      userId: identity?.userId ?? null,
    });
    setIdentity(null);
    cartController.clearAllCachedCarts();
  }, [cartController, identity?.userId]);

  const activeCart = cartState.activeCartStoreId
    ? (cartState.cartsByStore[cartState.activeCartStoreId] ?? null)
    : null;

  return (
    <SessionContext.Provider
      value={{
        identity,
        isLoading,
        bootstrap,
        refreshIdentity,
        signOut,
        cartsByStore: cartState.cartsByStore,
        activeCartStoreId: cartState.activeCartStoreId,
        activeCart,
        cartLoading: cartState.cartLoading,
        cartMutatingByKey: cartState.cartMutatingByKey,
        cartError: cartState.cartError,
        loadAllCarts: cartController.loadAllCarts,
        loadStoreCart: cartController.loadStoreCart,
        setActiveCartStore: cartController.setActiveCartStore,
        addItemToCart: cartController.addItemToCart,
        updateLineQuantity: cartController.updateLineQuantity,
        removeLineItem: cartController.removeLineItem,
        clearStoreCart: cartController.clearStoreCart,
        clearCachedStoreCart: cartController.clearCachedStoreCart,
        runWithStoreOrderLock: cartController.runWithStoreOrderLock,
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
