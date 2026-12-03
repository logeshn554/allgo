'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Alert, Card, Chip, Separator, Surface } from '@heroui/react';
import type { AuthenticatedIdentity } from '@org/types';
import { AppButton, AuthCard, AuthHeader, AuthLoadingState } from '@org/ui-web';
import { driverApi } from '../../../lib/auth';

export default function DocumentVerificationPage() {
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

  const partner = identity.mobilityPartner;
  const approved = partner?.verificationStatus === 'approved';

  return (
    <AuthCard>
      <AuthHeader
        badge="Partner Verification"
        title={approved ? 'Partner Approved' : 'Document Verification'}
        subtitle={
          approved
            ? 'You are approved to go online and accept delivery or ride jobs.'
            : 'Your profile and vehicle are under review. Dispatch access is locked until approved by an administrator.'
        }
      />
      <Card.Content className="flex flex-col gap-3">
        {partner ? (
          <Surface
            variant="secondary"
            className="flex items-center justify-between gap-3 rounded-xl border border-border p-3.5"
          >
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-foreground">{partner.fullName}</p>
              <p className="text-xs text-muted">
                Capabilities: {partner.capabilities.join(', ') || 'None'}
              </p>
            </div>
            <Chip
              size="sm"
              variant="soft"
              color={
                partner.verificationStatus === 'approved'
                  ? 'success'
                  : partner.verificationStatus === 'rejected'
                    ? 'danger'
                    : 'warning'
              }
            >
              <Chip.Label className="capitalize">{partner.verificationStatus}</Chip.Label>
            </Chip>
          </Surface>
        ) : (
          <Alert
            status="default"
            className="rounded-xl border border-border bg-surface-secondary/60"
          >
            <Alert.Indicator />
            <Alert.Content>
              <Alert.Description className="text-sm text-muted">
                No partner application submitted yet.
              </Alert.Description>
            </Alert.Content>
          </Alert>
        )}
      </Card.Content>
      <Card.Footer className="flex flex-col gap-3 pt-3">
        <Separator />
        {!partner ? (
          <AppButton
            variant="primary"
            className="w-full"
            onPress={() => router.push('/partner-onboarding')}
          >
            Start Partner Onboarding
          </AppButton>
        ) : (
          <AppButton variant="primary" className="w-full" onPress={() => router.push('/dashboard')}>
            Open Partner Dashboard
          </AppButton>
        )}
      </Card.Footer>
    </AuthCard>
  );
}
