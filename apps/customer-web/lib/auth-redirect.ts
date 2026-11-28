/**
 * Validates a relative `?redirect=` parameter so post-login navigation
 * stays inside the customer web app and avoids auth redirect loops.
 */
export function resolveSafeCustomerRedirect(redirectParam: string | null): string {
  if (
    redirectParam?.startsWith('/') &&
    !redirectParam.startsWith('//') &&
    !redirectParam.startsWith('/login') &&
    !redirectParam.startsWith('/signup')
  ) {
    return redirectParam;
  }
  return '/';
}
