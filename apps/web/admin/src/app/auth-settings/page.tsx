'use client';

import { Card, Chip } from '@heroui/react';
import type { EffectiveAppAuthPolicy } from '@org/types';
import { useEffect, useState } from 'react';
import { AdminShell } from '../../components/admin-shell';

const APPS = ['customer', 'merchant', 'driver', 'admin'] as const;

export default function AdminAuthSettingsPage() {
  const [policies, setPolicies] = useState<Record<string, EffectiveAppAuthPolicy>>({});
  const apiBaseUrl = process.env['NEXT_PUBLIC_API_URL'] ?? 'http://localhost:3333';

  useEffect(() => {
    let active = true;
    async function loadPolicies() {
      try {
        const entries = await Promise.all(
          APPS.map(async (appId) => {
            const res = await fetch(`${apiBaseUrl}/api/v1/auth/policy?appId=${appId}`);
            if (!res.ok) return null;
            return [appId, (await res.json()) as EffectiveAppAuthPolicy] as const;
          }),
        );
        if (!active) return;
        const map: Record<string, EffectiveAppAuthPolicy> = {};
        for (const entry of entries) {
          if (entry) map[entry[0]] = entry[1];
        }
        setPolicies(map);
      } catch {
        // API may be offline in static preview
      }
    }
    void loadPolicies();
    return () => {
      active = false;
    };
  }, [apiBaseUrl]);

  return (
    <AdminShell>
      <div>
        <h1 className="text-2xl font-semibold text-foreground">Per-App Auth Policy</h1>
        <p className="mt-1 text-sm text-muted">
          Effective runtime policies resolved from database settings and environment overrides.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {APPS.map((appId) => {
          const policy = policies[appId];
          return (
            <Card key={appId}>
              <Card.Header>
                <Card.Title className="capitalize">{appId}</Card.Title>
              </Card.Header>
              <Card.Content>
                {policy ? (
                  <div className="flex flex-wrap gap-2">
                    <Chip color={policy.emailPasswordEnabled ? 'success' : 'default'}>
                      Password: {policy.emailPasswordEnabled ? 'On' : 'Off'}
                    </Chip>
                    <Chip color={policy.phoneOtpEnabled ? 'success' : 'default'}>
                      Phone OTP: {policy.phoneOtpEnabled ? 'On' : 'Off'}
                    </Chip>
                    <Chip color={policy.emailOtpEnabled ? 'success' : 'default'}>
                      Email OTP: {policy.emailOtpEnabled ? 'On' : 'Off'}
                    </Chip>
                    <Chip color={policy.allowSelfSignup ? 'accent' : 'default'}>
                      Signup: {policy.allowSelfSignup ? 'Allowed' : 'Disabled'}
                    </Chip>
                    <Chip>2FA: {policy.twoFactorPolicy}</Chip>
                  </div>
                ) : (
                  <p className="text-sm text-muted">Connect API to load live policy.</p>
                )}
              </Card.Content>
            </Card>
          );
        })}
      </div>
    </AdminShell>
  );
}
