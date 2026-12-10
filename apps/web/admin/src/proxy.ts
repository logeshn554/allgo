import { NextResponse, type NextRequest } from 'next/server';
import { APP_IDS } from '@org/constants';
import type { AuthenticatedIdentity } from '@org/types';

const AUTH_PATHS = new Set(['/login', '/verify-otp', '/forgot-password', '/reset-password']);
const PUBLIC_PATHS = new Set([...AUTH_PATHS, '/forbidden']);

function hasBetterAuthSessionCookie(request: NextRequest): boolean {
  return Boolean(
    request.cookies.get('allgo.session_token')?.value ||
    request.cookies.get('__Secure-allgo.session_token')?.value,
  );
}

function isSafeRelativePath(path: string | null): path is string {
  return Boolean(path && path.startsWith('/') && !path.startsWith('//'));
}

function withSecurityHeaders(response: NextResponse): NextResponse {
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('X-Frame-Options', 'DENY');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  return response;
}

function redirectToLogin(request: NextRequest, pathname: string): NextResponse {
  const loginUrl = new URL('/login', request.url);
  if (pathname !== '/' && isSafeRelativePath(pathname)) {
    loginUrl.searchParams.set('next', pathname);
  }
  return withSecurityHeaders(NextResponse.redirect(loginUrl));
}

type SessionCheckState = 'authenticated' | 'unauthenticated' | 'forbidden' | 'unavailable';

async function checkAdminSession(request: NextRequest): Promise<SessionCheckState> {
  const apiBase =
    process.env['API_INTERNAL_URL'] ||
    process.env['NEXT_PUBLIC_API_URL'] ||
    (process.env['NODE_ENV'] !== 'production' ? 'http://localhost:3000' : '');
  if (!apiBase) {
    throw new Error('API_INTERNAL_URL or NEXT_PUBLIC_API_URL must be configured in production');
  }

  try {
    const res = await fetch(`${apiBase}/api/me`, {
      method: 'GET',
      headers: {
        cookie: request.headers.get('cookie') ?? '',
        'x-app-id': APP_IDS.ADMIN,
      },
      cache: 'no-store',
    });

    if (res.status === 401) {
      return 'unauthenticated';
    }
    if (res.status === 403) {
      return 'forbidden';
    }
    if (!res.ok) {
      return 'unavailable';
    }

    const payload = (await res.json()) as {
      success?: boolean;
      data?: AuthenticatedIdentity;
    };

    if (!payload.success || !payload.data) {
      return 'unauthenticated';
    }

    if (
      payload.data.banned ||
      !payload.data.platformStaff ||
      payload.data.platformStaff.status !== 'active'
    ) {
      return 'forbidden';
    }

    return 'authenticated';
  } catch {
    return 'unavailable';
  }
}

export async function proxy(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;
  const hasSession = hasBetterAuthSessionCookie(request);
  const isAuthRoute = AUTH_PATHS.has(pathname);
  const isPublicRoute = PUBLIC_PATHS.has(pathname);

  if (!hasSession) {
    if (!isPublicRoute) {
      return redirectToLogin(request, pathname);
    }
    return withSecurityHeaders(NextResponse.next());
  }

  const sessionState = await checkAdminSession(request);

  if (sessionState === 'authenticated') {
    if (isAuthRoute) {
      const nextParam = searchParams.get('next');
      const target = isSafeRelativePath(nextParam) && !AUTH_PATHS.has(nextParam) ? nextParam : '/';
      return withSecurityHeaders(NextResponse.redirect(new URL(target, request.url)));
    }
    return withSecurityHeaders(NextResponse.next());
  }

  if (sessionState === 'unauthenticated') {
    if (!isPublicRoute) {
      return redirectToLogin(request, pathname);
    }
    return withSecurityHeaders(NextResponse.next());
  }

  if (sessionState === 'forbidden') {
    if (!isPublicRoute) {
      return withSecurityHeaders(NextResponse.redirect(new URL('/forbidden', request.url)));
    }
    return withSecurityHeaders(NextResponse.next());
  }

  // Fail closed on 'unavailable' so transient API outages never bypass auth on protected routes
  if (!isPublicRoute) {
    return redirectToLogin(request, pathname);
  }
  return withSecurityHeaders(NextResponse.next());
}

export const config = {
  matcher: [
    '/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};
