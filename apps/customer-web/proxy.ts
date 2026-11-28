import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';

const CUSTOMER_SESSION_COOKIE = 'allgo_session_customer';
const AUTH_ROUTES = ['/login', '/signup'];
const PRIVATE_ROUTES = ['/checkout', '/orders', '/account'];

function matchesRoute(pathname: string, routes: string[]): boolean {
  return routes.some((route) => pathname === route || pathname.startsWith(`${route}/`));
}

export default function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  // Strictly read the customer-scoped session cookie (isolated from admin/merchant/partner/hub)
  const tokenFromCookie = request.cookies.get(CUSTOMER_SESSION_COOKIE)?.value;
  const authHeader = request.headers.get('authorization');
  const tokenFromHeader = authHeader?.startsWith('Bearer ') ? authHeader.substring(7) : null;
  const token = (tokenFromCookie || tokenFromHeader)?.trim();
  const hasSession = Boolean(token);

  const isAuthRoute = matchesRoute(pathname, AUTH_ROUTES);
  const isPrivateRoute = matchesRoute(pathname, PRIVATE_ROUTES);

  // 1. Auth routes (/login, /signup):
  //    - Clear stale cookie on ?session_expired=1
  //    - Allow OAuth callbacks (?oauth_code=...) and explicit ?add_account=1
  //    - Redirect already signed-in customers to safe ?redirect= or /
  if (isAuthRoute) {
    const isAddAccount = request.nextUrl.searchParams.get('add_account') === '1';
    const isSessionExpired = request.nextUrl.searchParams.get('session_expired') === '1';
    const hasOAuthCode = Boolean(request.nextUrl.searchParams.get('oauth_code'));

    if (isSessionExpired) {
      const response = NextResponse.next();
      if (tokenFromCookie) {
        response.cookies.delete(CUSTOMER_SESSION_COOKIE);
      }
      return response;
    }

    if (hasSession && !isAddAccount && !hasOAuthCode) {
      const redirectParam = request.nextUrl.searchParams.get('redirect');
      const isSafeRedirect =
        Boolean(redirectParam) &&
        redirectParam!.startsWith('/') &&
        !redirectParam!.startsWith('//') &&
        !matchesRoute(redirectParam!, AUTH_ROUTES);
      return NextResponse.redirect(new URL(isSafeRedirect ? redirectParam! : '/', request.url));
    }

    return NextResponse.next();
  }

  // 2. Private customer routes (/checkout, /orders, /orders/[id], /account):
  //    Require an active customer session cookie and bounce guests cleanly to /login?redirect=...
  if (isPrivateRoute && !hasSession) {
    const loginUrl = new URL('/login', request.url);
    const fullTarget = `${pathname}${search || ''}`;
    if (fullTarget && fullTarget !== '/') {
      loginUrl.searchParams.set('redirect', fullTarget);
    }
    return NextResponse.redirect(loginUrl);
  }

  // 3. Public storefront routes (/, /search, /store/[outletId], /rides) remain accessible to both guests & customers
  return NextResponse.next();
}

export { proxy };

export const config = {
  matcher: [
    '/',
    '/login',
    '/signup',
    '/search',
    '/store/:path*',
    '/rides/:path*',
    '/checkout/:path*',
    '/orders/:path*',
    '/account/:path*',
  ],
};
