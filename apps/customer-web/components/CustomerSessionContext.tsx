'use client';

import { customerApi } from '@/lib/api';
import { usePathname } from 'next/navigation';
import type React from 'react';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

interface CustomerSessionContextValue {
  user: any | null;
  addresses: any[];
  cart: any | null;
  cartCount: number;
  defaultAddress: any | null;
  sessionLoaded: boolean;
  refreshSession: () => Promise<void>;
  refreshCart: () => Promise<void>;
  refreshAddresses: () => Promise<void>;
  clearLocalSession: () => void;
}

const CustomerSessionContext = createContext<CustomerSessionContextValue | null>(null);

export function CustomerSessionProvider({
  initialUser = null,
  children,
}: {
  initialUser?: any | null;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [user, setUser] = useState<any | null>(initialUser);
  const [addresses, setAddresses] = useState<any[]>([]);
  const [cart, setCart] = useState<any | null>(null);
  const [sessionLoaded, setSessionLoaded] = useState(false);

  const refreshCart = useCallback(async () => {
    try {
      const nextCart = await customerApi.getCart();
      setCart(nextCart || null);
    } catch {
      setCart(null);
    }
  }, []);

  const refreshAddresses = useCallback(async () => {
    try {
      const nextAddrs = await customerApi.listAddresses();
      setAddresses(Array.isArray(nextAddrs) ? nextAddrs : []);
    } catch {
      setAddresses([]);
    }
  }, []);

  const refreshSession = useCallback(async () => {
    try {
      localStorage.removeItem('allgo_customer_token');
    } catch {}

    try {
      const me = await customerApi.getMe();
      setUser(me || null);
      if (me?.id) {
        const [addrs, nextCart] = await Promise.all([
          customerApi.listAddresses().catch(() => []),
          customerApi.getCart().catch(() => null),
        ]);
        setAddresses(Array.isArray(addrs) ? addrs : []);
        setCart(nextCart || null);
      } else {
        setAddresses([]);
        setCart(null);
      }
    } catch {
      setUser(null);
      setAddresses([]);
      setCart(null);
    } finally {
      setSessionLoaded(true);
    }
  }, []);

  const clearLocalSession = useCallback(() => {
    setUser(null);
    setAddresses([]);
    setCart(null);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('allgo:cart-updated'));
      window.dispatchEvent(new CustomEvent('allgo:address-updated'));
    }
  }, []);

  useEffect(() => {
    if (pathname) {
      void refreshSession();
    } else {
      void refreshSession();
    }
  }, [pathname, refreshSession]);

  useEffect(() => {
    const onCart = () => {
      void refreshCart();
    };
    const onAddr = () => {
      void refreshAddresses();
    };
    window.addEventListener('allgo:cart-updated', onCart);
    window.addEventListener('allgo:address-updated', onAddr);
    return () => {
      window.removeEventListener('allgo:cart-updated', onCart);
      window.removeEventListener('allgo:address-updated', onAddr);
    };
  }, [refreshCart, refreshAddresses]);

  const cartCount = useMemo(
    () =>
      Array.isArray(cart?.items)
        ? cart.items.reduce((sum: number, item: any) => sum + Number(item.quantity || 1), 0)
        : 0,
    [cart],
  );

  const defaultAddress = useMemo(
    () => addresses.find((a) => a.isDefault || a.is_default) || addresses[0] || null,
    [addresses],
  );

  const value = useMemo<CustomerSessionContextValue>(
    () => ({
      user,
      addresses,
      cart,
      cartCount,
      defaultAddress,
      sessionLoaded,
      refreshSession,
      refreshCart,
      refreshAddresses,
      clearLocalSession,
    }),
    [
      user,
      addresses,
      cart,
      cartCount,
      defaultAddress,
      sessionLoaded,
      refreshSession,
      refreshCart,
      refreshAddresses,
      clearLocalSession,
    ],
  );

  return (
    <CustomerSessionContext.Provider value={value}>{children}</CustomerSessionContext.Provider>
  );
}

export function useCustomerSession() {
  return useContext(CustomerSessionContext);
}
