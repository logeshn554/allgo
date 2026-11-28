'use client';

import { AllGoAuthPortal, AllGoAuthPortalSkeleton } from '@allgo/ui';
import { useRouter } from 'next/navigation';
import { Suspense } from 'react';

export default function PartnerSignupPage() {
  const router = useRouter();

  return (
    <main className="flex min-h-screen items-center justify-center bg-muted/30 px-4 py-12">
      <Suspense fallback={<AllGoAuthPortalSkeleton />}>
        <AllGoAuthPortal
          appId="partner"
          brandInitial="P"
          title="Partner Sign Up"
          mode="signup"
          switchModeHref="/login"
          enableOnboarding
          redirectIfAuthenticatedTo="/"
          onAuthenticated={() => {
            try {
              localStorage.removeItem('allgo_partner_token');
            } catch {}
            router.push('/');
          }}
        />
      </Suspense>
    </main>
  );
}
