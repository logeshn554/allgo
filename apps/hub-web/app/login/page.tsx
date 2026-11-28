'use client';

import { AllGoAuthPortal, AllGoAuthPortalSkeleton } from '@allgo/ui';
import { useRouter } from 'next/navigation';
import { Suspense } from 'react';

export default function HubLoginPage() {
  const router = useRouter();

  return (
    <main className="flex min-h-screen items-center justify-center bg-muted/30 px-4 py-12">
      <Suspense fallback={<AllGoAuthPortalSkeleton />}>
        <AllGoAuthPortal
          appId="hub"
          brandInitial="H"
          title="AllGo Hub Operations"
          mode="login"
          switchModeHref="/signup"
          enableOnboarding
          redirectIfAuthenticatedTo="/"
          onAuthenticated={() => {
            try {
              localStorage.removeItem('allgo_hub_token');
            } catch {}
            router.push('/');
          }}
        />
      </Suspense>
    </main>
  );
}
