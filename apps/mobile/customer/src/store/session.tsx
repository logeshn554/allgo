import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { APP_IDS } from '@org/constants';
import { performSafeSignOut, resolveBootRoute, type BootRouteResult } from '@org/auth/mobile-gate';
import type { AuthenticatedIdentity } from '@org/types';
import { mobileCustomerApi, mobileCustomerAuthClient } from '../lib/auth';

export type CartOrderType = 'food' | 'grocery' | 'product' | 'home_food';

export interface CartItem {
  id: string;
  name: string;
  price: number;
  quantity: number;
  itemType?: CartOrderType;
}

interface SessionContextValue {
  identity: AuthenticatedIdentity | null;
  isLoading: boolean;
  bootstrap: () => Promise<BootRouteResult>;
  refreshIdentity: () => Promise<AuthenticatedIdentity | null>;
  signOut: () => Promise<void>;
  cartItems: CartItem[];
  cartMerchantId: string | null;
  addToCart: (item: Omit<CartItem, 'quantity'>, merchantId: string) => boolean;
  replaceCart: (items: CartItem[], merchantId: string) => void;
  updateCartQuantity: (id: string, quantity: number) => void;
  clearCart: () => void;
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
  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const [cartMerchantId, setCartMerchantId] = useState<string | null>(null);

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
      }
      return result;
    } finally {
      setIsLoading(false);
    }
  }, []);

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
    setCartItems([]);
    setCartMerchantId(null);
  }, [identity?.userId]);

  const addToCart = useCallback(
    (item: Omit<CartItem, 'quantity'>, merchantId: string): boolean => {
      if (cartMerchantId && cartMerchantId !== merchantId && cartItems.length > 0) {
        return false;
      }
      setCartMerchantId(merchantId);
      setCartItems((prev) => {
        const existing = prev.find((i) => i.id === item.id);
        if (existing) {
          return prev.map((i) => (i.id === item.id ? { ...i, quantity: i.quantity + 1 } : i));
        }
        return [...prev, { ...item, quantity: 1 }];
      });
      return true;
    },
    [cartItems.length, cartMerchantId],
  );

  const replaceCart = useCallback((items: CartItem[], merchantId: string) => {
    const validItems = items.filter((i) => i.quantity > 0);
    setCartItems(validItems);
    setCartMerchantId(validItems.length > 0 ? merchantId : null);
  }, []);

  const updateCartQuantity = useCallback((id: string, quantity: number) => {
    setCartItems((prev) => {
      const next =
        quantity <= 0
          ? prev.filter((i) => i.id !== id)
          : prev.map((i) => (i.id === id ? { ...i, quantity } : i));
      if (next.length === 0) {
        queueMicrotask(() => setCartMerchantId(null));
      }
      return next;
    });
  }, []);

  const clearCart = useCallback(() => {
    setCartItems([]);
    setCartMerchantId(null);
  }, []);

  return (
    <SessionContext.Provider
      value={{
        identity,
        isLoading,
        bootstrap,
        refreshIdentity,
        signOut,
        cartItems,
        cartMerchantId,
        addToCart,
        replaceCart,
        updateCartQuantity,
        clearCart,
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
