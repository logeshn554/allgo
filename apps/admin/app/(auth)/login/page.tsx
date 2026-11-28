'use client';

import { API_BASE } from '@/data/api/base-client';
import { useAuth } from '@/lib/auth-context';
import { AllGoAuthPortal, AllGoAuthPortalSkeleton } from '@allgo/ui';
import { useRouter } from 'next/navigation';
import { Suspense } from 'react';

function AdminLoginPortal() {
  const router = useRouter();
  const { refreshUser } = useAuth();

  return (
    <AllGoAuthPortal
      appId="admin"
      apiBaseUrl={API_BASE}
      brandInitial="A"
      title="AllGo Super Console"
      mode="login"
      redirectIfAuthenticatedTo="/admin/dashboard"
      onAuthenticated={async (res) => {
        const roles = res?.user?.roles || [];
        if (roles.length > 0 && !roles.includes('ADMIN') && !roles.includes('SUPER_ADMIN')) {
          router.push('/admin/dashboard');
          return;
        }
        await refreshUser();
        router.push('/admin/dashboard');
      }}
    />
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<AllGoAuthPortalSkeleton showSwitchMode={false} />}>
      <AdminLoginPortal />
    </Suspense>
  );
}
