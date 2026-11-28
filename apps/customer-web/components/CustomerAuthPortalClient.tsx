'use client';

import { resolveSafeCustomerRedirect } from '@/lib/auth-redirect';
import { AllGoAuthPortal, type AuthPortalPolicy, toast } from '@allgo/ui';
import { useRouter, useSearchParams } from 'next/navigation';

export function CustomerAuthPortalClient({
  mode,
  initialPolicy,
}: {
  mode: 'login' | 'signup';
  initialPolicy?: AuthPortalPolicy | null;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectParam = searchParams.get('redirect');
  const safeRedirect = resolveSafeCustomerRedirect(redirectParam);
  const switchBase = mode === 'login' ? '/signup' : '/login';
  const switchModeHref = redirectParam
    ? `${switchBase}?redirect=${encodeURIComponent(redirectParam)}`
    : switchBase;

  return (
    <AllGoAuthPortal
      appId="customer"
      brandInitial="A"
      title={mode === 'signup' ? 'Create AllGo Account' : 'AllGo Customer'}
      mode={mode}
      switchModeHref={switchModeHref}
      initialPolicy={initialPolicy}
      onSwitchMode={(href) => router.push(href)}
      redirectIfAuthenticatedTo={safeRedirect}
      onAuthenticated={(result) => {
        try {
          localStorage.removeItem('allgo_customer_token');
        } catch {}

        const user = result?.user;
        const isNewUser = result?.isNewUser ?? false;
        const missingProfile = !user?.fullName || !user?.email || !user?.phone;

        if (isNewUser || missingProfile) {
          toast.add({
            title: isNewUser ? 'Welcome to AllGo!' : 'Signed in',
            description: 'Complete your profile & delivery address to get started.',
            type: 'info',
            timeout: 4500,
          });
        } else {
          toast.add({
            title: 'Signed in',
            description: `Welcome back${user?.fullName ? `, ${user.fullName.split(' ')[0]}` : ''}!`,
            type: 'success',
            timeout: 3000,
          });
        }

        router.push(safeRedirect);
        router.refresh();
      }}
    />
  );
}
