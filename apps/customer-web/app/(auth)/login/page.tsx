import { CustomerAuthPortalClient } from '@/components/CustomerAuthPortalClient';
import { getCustomerAuthPolicy } from '@/lib/server-auth';
import { AllGoAuthPortalSkeleton } from '@allgo/ui';
import { Suspense } from 'react';

export default async function CustomerLoginPage() {
  const initialPolicy = await getCustomerAuthPolicy();

  return (
    <Suspense fallback={<AllGoAuthPortalSkeleton showSwitchMode />}>
      <CustomerAuthPortalClient mode="login" initialPolicy={initialPolicy} />
    </Suspense>
  );
}
