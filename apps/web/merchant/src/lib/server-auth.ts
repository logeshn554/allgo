import { cookies } from 'next/headers';
import { APP_IDS, type AppId } from '@org/constants';
import type { AuthenticatedIdentity } from '@org/types';

export type ServerIdentityResult =
  | { status: 'authenticated'; identity: AuthenticatedIdentity }
  | { status: 'unauthenticated' }
  | { status: 'forbidden' };

export async function getServerIdentity(
  appId: AppId = APP_IDS.MERCHANT,
): Promise<ServerIdentityResult> {
  const cookieStore = await cookies();
  const hasSessionCookie = Boolean(
    cookieStore.get('allgo.session_token')?.value ||
    cookieStore.get('__Secure-allgo.session_token')?.value,
  );

  if (!hasSessionCookie) {
    return { status: 'unauthenticated' };
  }

  const apiBase =
    process.env['API_INTERNAL_URL'] ||
    process.env['NEXT_PUBLIC_API_URL'] ||
    (process.env['NODE_ENV'] !== 'production' ? 'http://localhost:3000' : '');
  if (!apiBase) {
    throw new Error('API_INTERNAL_URL or NEXT_PUBLIC_API_URL must be configured in production');
  }

  const res = await fetch(`${apiBase}/api/me`, {
    method: 'GET',
    headers: {
      cookie: cookieStore.toString(),
      'x-app-id': appId,
    },
    cache: 'no-store',
  });

  if (res.status === 401) {
    return { status: 'unauthenticated' };
  }

  if (res.status === 403) {
    return { status: 'forbidden' };
  }

  if (!res.ok) {
    throw new Error(`Failed to verify session (${res.status})`);
  }

  const payload = (await res.json()) as {
    success: boolean;
    data?: AuthenticatedIdentity;
  };

  if (!payload.success || !payload.data) {
    return { status: 'unauthenticated' };
  }

  if (payload.data.banned) {
    return { status: 'forbidden' };
  }

  return { status: 'authenticated', identity: payload.data };
}
