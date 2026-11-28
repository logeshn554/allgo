import { CustomerAuthPortalClient } from '@/components/CustomerAuthPortalClient';
import { getCustomerAuthPolicy } from '@/lib/server-auth';
import { AllGoAuthPortalSkeleton } from '@allgo/ui';
import { Suspense } from 'react';

export default async function CustomerSignupPage() {
  const initialPolicy = await getCustomerAuthPolicy();

  return (
    <Suspense fallback={<AllGoAuthPortalSkeleton showSwitchMode />}>
      <CustomerAuthPortalClient mode="signup" initialPolicy={initialPolicy} />
    </Suspense>
  );
}
