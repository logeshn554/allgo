'use client';

import { AllGoAuthPortal, AllGoAuthPortalSkeleton } from '@allgo/ui';
import { useRouter } from 'next/navigation';
import { Suspense } from 'react';

export default function PartnerLoginPage() {
  const router = useRouter();

  return (
    <main className="flex min-h-screen items-center justify-center bg-muted/30 px-4 py-12">
      <Suspense fallback={<AllGoAuthPortalSkeleton />}>
        <AllGoAuthPortal
          appId="partner"
          brandInitial="P"
          title="AllGo Partner Portal"
          mode="login"
          switchModeHref="/signup"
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
