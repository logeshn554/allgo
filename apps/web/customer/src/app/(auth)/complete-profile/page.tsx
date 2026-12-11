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
  resolveCoordinatesFromAddress,
} from '@org/ui-web';
import { customerApi } from '../../../lib/auth';

export default function CustomerCompleteProfilePage() {
  const router = useRouter();
  const [identity, setIdentity] = useState<AuthenticatedIdentity | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const me = await customerApi.get<AuthenticatedIdentity>('/me');
        if (!active) return;
        if (me.customerProfile) {
          router.replace('/dashboard');
          return;
        }
        setIdentity(me);
      } catch {
        if (active) router.replace('/login');
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [router]);

  if (loading || !identity) {
    return <AuthLoadingState />;
  }

  return (
    <AuthCard>
      <AuthHeader
        badge="Step 2 of 2"
        title="Complete your profile"
        subtitle="Add your name and default delivery address to start ordering."
      />
      <Card.Content>
        <ProfileCompletionForm
          phoneNumber={identity.phoneNumber}
          initialName={identity.name !== identity.phoneNumber ? identity.name : ''}
          requireAddress
          submitLabel="Save & Start Exploring"
          onSubmit={async (values) => {
            let latitude = values.latitude;
            let longitude = values.longitude;
            if (latitude === undefined || longitude === undefined) {
              const resolved = await resolveCoordinatesFromAddress({
                addressLine1: values.addressLine1,
                city: values.city,
                state: values.state,
                postalCode: values.postalCode,
              });
              if (!resolved) {
                throw new Error('Could not resolve coordinates for your address. Use Current GPS or enter a valid city.');
              }
              latitude = resolved.latitude;
              longitude = resolved.longitude;
            }
            await customerApi.post('/customers/onboard', {
              displayName: values.displayName,
              contactEmail: values.contactEmail || undefined,
              defaultAddress: {
                label: 'Home',
                addressLine1: values.addressLine1,
                city: values.city,
                state: values.state,
                postalCode: values.postalCode,
                latitude,
                longitude,
              },
            });
            appToast.success('Profile saved', 'Welcome to AllGo!');
            router.replace('/dashboard');
          }}
        />
      </Card.Content>
    </AuthCard>
  );
}
