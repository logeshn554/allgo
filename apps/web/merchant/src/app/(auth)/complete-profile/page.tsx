'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Card } from '@heroui/react';
import type { AuthenticatedIdentity } from '@org/types';
import {
  AuthCard,
  AuthHeader,
  AuthLoadingState,
  ProfileCompletionForm,
  appToast,
} from '@org/ui-web';
import { merchantApi } from '../../../lib/auth';

export default function MerchantCompleteProfilePage() {
  const router = useRouter();
  const [identity, setIdentity] = useState<AuthenticatedIdentity | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    merchantApi
      .get<AuthenticatedIdentity>('/me')
      .then((me) => setIdentity(me))
      .catch(() => router.replace('/login'))
      .finally(() => setLoading(false));
  }, [router]);

  if (loading || !identity) {
    return <AuthLoadingState />;
  }

  return (
    <AuthCard>
      <AuthHeader
        badge="Step 1 of 2"
        title="Owner details"
        subtitle="Confirm your personal contact details before registering your business."
      />
      <Card.Content>
        <ProfileCompletionForm
          phoneNumber={identity.phoneNumber}
          initialName={identity.name !== identity.phoneNumber ? identity.name : ''}
          submitLabel="Continue to Business Onboarding"
          onSubmit={async (values) => {
            if (typeof window !== 'undefined') {
              sessionStorage.setItem(
                'allgo_merchant_owner_draft',
                JSON.stringify({
                  displayName: values.displayName,
                  contactEmail: values.contactEmail,
                }),
              );
            }
            appToast.success('Personal details saved');
            router.push('/business-onboarding');
          }}
        />
      </Card.Content>
    </AuthCard>
  );
}
