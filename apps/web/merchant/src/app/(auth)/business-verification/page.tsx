'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Alert, Card, Chip, Separator, Surface } from '@heroui/react';
import type { AuthenticatedIdentity } from '@org/types';
import { AppButton, AuthCard, AuthHeader, AuthLoadingState } from '@org/ui-web';
import { merchantApi } from '../../../lib/auth';

export default function BusinessVerificationPage() {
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

  const memberships = identity.merchantMemberships;
  const approved = memberships.some((m) => m.verificationStatus === 'approved');

  return (
    <AuthCard>
      <AuthHeader
        badge="Merchant Verification"
        title={approved ? 'Business Verified' : 'Verification Pending'}
        subtitle={
          approved
            ? 'Your merchant account is approved for live orders and catalog management.'
            : 'Authentication succeeded, but operational permissions are locked until an administrator approves your business.'
        }
      />
      <Card.Content className="flex flex-col gap-3">
        {memberships.length === 0 ? (
          <Alert
            status="default"
            className="rounded-xl border border-border bg-surface-secondary/60"
          >
            <Alert.Indicator />
            <Alert.Content>
              <Alert.Description className="text-sm text-muted">
                No business profile found yet.
              </Alert.Description>
            </Alert.Content>
          </Alert>
        ) : (
          memberships.map((m) => (
            <Surface
              key={m.id}
              variant="secondary"
              className="flex items-center justify-between gap-3 rounded-xl border border-border p-3.5"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-foreground">{m.merchantName}</p>
                <p className="text-xs text-muted capitalize">{m.businessType.replace(/_/g, ' ')}</p>
              </div>
              <Chip
                size="sm"
                variant="soft"
                color={
                  m.verificationStatus === 'approved'
                    ? 'success'
                    : m.verificationStatus === 'rejected'
                      ? 'danger'
                      : 'warning'
                }
              >
                <Chip.Label className="capitalize">{m.verificationStatus}</Chip.Label>
              </Chip>
            </Surface>
          ))
        )}
      </Card.Content>
      <Card.Footer className="flex flex-col gap-3 pt-3">
        <Separator />
        {memberships.length === 0 ? (
          <AppButton
            variant="primary"
            className="w-full"
            onPress={() => router.push('/business-onboarding')}
          >
            Start Business Onboarding
          </AppButton>
        ) : (
          <AppButton variant="primary" className="w-full" onPress={() => router.push('/dashboard')}>
            Open Merchant Studio
          </AppButton>
        )}
      </Card.Footer>
    </AuthCard>
  );
}
