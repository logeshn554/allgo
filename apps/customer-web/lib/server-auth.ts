import type { AuthPortalPolicy } from '@allgo/ui';
import { cookies } from 'next/headers';

const SERVER_API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';
export const CUSTOMER_SESSION_COOKIE = 'allgo_session_customer';

export interface CustomerServerAuthResult {
  hasSessionCookie: boolean;
  unauthorized: boolean;
  user: Record<string, any> | null;
}

/**
 * Resolves the customer session on the Next.js server using the isolated
 * `allgo_session_customer` cookie and `X-AllGo-App: customer` header.
 */
export async function getCustomerServerSession(): Promise<CustomerServerAuthResult> {
  const cookieStore = await cookies();
  const token = cookieStore.get(CUSTOMER_SESSION_COOKIE)?.value?.trim();

  if (!token) {
    return { hasSessionCookie: false, unauthorized: false, user: null };
  }

  try {
    const res = await fetch(`${SERVER_API_BASE}/v1/auth/me`, {
      headers: {
        Cookie: `${CUSTOMER_SESSION_COOKIE}=${encodeURIComponent(token)}`,
        'X-AllGo-App': 'customer',
      },
      cache: 'no-store',
    });

    if (res.status === 401) {
      return { hasSessionCookie: true, unauthorized: true, user: null };
    }

    if (res.ok) {
      const user = (await res.json()) as Record<string, any>;
      return { hasSessionCookie: true, unauthorized: false, user };
    }
  } catch {
    // Allow client recovery when API is temporarily unreachable during SSR
  }

  return { hasSessionCookie: true, unauthorized: false, user: null };
}

/**
 * Prefetches the public customer auth policy on the Next.js server so /login
 * and /signup render immediately without flashing a loading skeleton.
 */
export async function getCustomerAuthPolicy(): Promise<AuthPortalPolicy | null> {
  try {
    const res = await fetch(`${SERVER_API_BASE}/v1/auth/providers/public?app=customer`, {
      headers: { 'X-AllGo-App': 'customer' },
      next: { revalidate: 15 },
    });
    if (!res.ok) return null;
    return (await res.json()) as AuthPortalPolicy;
  } catch {
    return null;
  }
}
