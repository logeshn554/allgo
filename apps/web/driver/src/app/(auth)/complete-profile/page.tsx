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
import { driverApi } from '../../../lib/auth';

export default function DriverCompleteProfilePage() {
  const router = useRouter();
  const [identity, setIdentity] = useState<AuthenticatedIdentity | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    driverApi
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
        badge="Step 1 of 3"
        title="Partner contact details"
        subtitle="Confirm your name before selecting your service capabilities."
      />
      <Card.Content>
        <ProfileCompletionForm
          phoneNumber={identity.phoneNumber}
          initialName={identity.name !== identity.phoneNumber ? identity.name : ''}
          submitLabel="Continue to Partner Onboarding"
          onSubmit={async (values) => {
            if (typeof window !== 'undefined') {
              sessionStorage.setItem(
                'allgo_partner_draft',
                JSON.stringify({
                  fullName: values.displayName,
                }),
              );
            }
            appToast.success('Details saved');
            router.push('/partner-onboarding');
          }}
        />
      </Card.Content>
    </AuthCard>
  );
}
