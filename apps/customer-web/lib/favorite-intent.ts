'use client';

import { useCustomerSession } from '@/components/CustomerSessionContext';
import { customerApi } from '@/lib/api';
import { decodeStoreRef, encodeStoreRef, storeHref } from '@/lib/store-ref';
import { toast } from '@allgo/ui';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef } from 'react';

type RouterLike = ReturnType<typeof useRouter>;

/**
 * Shows a toast and routes unauthenticated users to `/login?redirect=...`
 * with `?fav=<outletId>` preserved so the store is auto-saved after sign-in.
 */
export function redirectToLoginWithFavorite(router: RouterLike, outletId: string) {
  const encodedFav = encodeStoreRef(outletId);
  let targetUrl = `/?fav=${encodeURIComponent(encodedFav)}`;
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    params.set('fav', encodedFav);
    const qs = params.toString();
    targetUrl = `${window.location.pathname}${qs ? `?${qs}` : ''}`;
  }

  toast.add({
    title: 'Sign in to save favorite',
    description: 'We will automatically save this store once you sign in.',
    type: 'info',
    timeout: 3000,
  });
  router.push(`/login?redirect=${encodeURIComponent(targetUrl)}`);
}

/**
 * Checks whether an API error message indicates an unauthenticated request,
 * or routes guests trying to add a product to `/login?redirect=<productPage>`
 * so they land right back on the product they missed out on after sign-in.
 */
export function isUnauthenticatedError(err: any): boolean {
  const msg = String(err?.message || '');
  return /sign in|unauthorized|authentication required|session expired|401/i.test(msg);
}

export function redirectToLoginForProduct(
  router: RouterLike,
  outletId: string,
  itemId?: string | null,
  itemName?: string,
) {
  const targetUrl = storeHref(outletId, itemId);
  toast.add({
    title: 'Sign in to add to cart',
    description: itemName
      ? `Sign in to add "${itemName}" — we'll bring you right back to this product.`
      : "We'll bring you right back to this product after sign-in.",
    type: 'info',
    timeout: 3500,
  });
  router.push(`/login?redirect=${encodeURIComponent(targetUrl)}`);
}

/**
 * Automatically saves the pending `?fav=<outletId>` store after the customer
 * completes sign-in and returns to the storefront, search, or store page.
 */
export function useAutoApplyFavorite(
  onApplied: (outletId: string) => void,
  explicitAuthenticated?: boolean,
) {
  const session = useCustomerSession();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const appliedRef = useRef<string | null>(null);
  const onAppliedRef = useRef(onApplied);
  onAppliedRef.current = onApplied;

  const isAuthenticated = Boolean(explicitAuthenticated || session?.user?.id);
  const rawFavParam = searchParams.get('fav');
  const favOutletId = rawFavParam ? decodeStoreRef(rawFavParam) : null;

  useEffect(() => {
    if (!isAuthenticated || !favOutletId) return;
    if (appliedRef.current === favOutletId) return;
    appliedRef.current = favOutletId;

    let cancelled = false;
    (async () => {
      try {
        const existing = await customerApi.getFavorites().catch(() => []);
        const alreadySaved =
          Array.isArray(existing) &&
          existing.some((f: any) => (f.id || f.outletId || f.outlet_id) === favOutletId);

        if (!alreadySaved) {
          await customerApi.toggleFavorite(favOutletId);
        }
        if (cancelled) return;
        onAppliedRef.current(favOutletId);
        toast.add({
          title: 'Store saved to favorites',
          type: 'success',
          timeout: 2500,
        });
      } catch {
        // Ignore if session not ready or outlet unavailable
      } finally {
        if (!cancelled) {
          const nextParams = new URLSearchParams(searchParams.toString());
          nextParams.delete('fav');
          const qs = nextParams.toString();
          router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, favOutletId, pathname, router, searchParams]);
}
