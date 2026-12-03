'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Card, Form, Label, Surface } from '@heroui/react';
import { PARTNER_CAPABILITIES } from '@org/constants';
import {
  AppButton,
  AppCheckbox,
  AppInput,
  AuthCard,
  AuthErrorMessage,
  AuthHeader,
  appToast,
} from '@org/ui-web';

export default function PartnerOnboardingPage() {
  const router = useRouter();
  const [fullName, setFullName] = useState('');
  const [city, setCity] = useState('Bengaluru');
  const [canDeliver, setCanDeliver] = useState(true);
  const [canRide, setCanRide] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const raw = sessionStorage.getItem('allgo_partner_draft');
      if (!raw) return;
      const draft = JSON.parse(raw) as { fullName?: string };
      if (draft.fullName) setFullName(draft.fullName);
    } catch {
      // Ignore malformed draft
    }
  }, []);

  function handleNext(e: FormEvent) {
    e.preventDefault();
    if (fullName.trim().length < 2) {
      setError('Full name is required.');
      return;
    }
    const capabilities: string[] = [];
    if (canDeliver) capabilities.push(PARTNER_CAPABILITIES.DELIVERY);
    if (canRide) capabilities.push(PARTNER_CAPABILITIES.RIDE);
    if (capabilities.length === 0) {
      setError('Select at least one service capability.');
      return;
    }
    setError(null);
    if (typeof window !== 'undefined') {
      sessionStorage.setItem(
        'allgo_partner_onboarding',
        JSON.stringify({
          fullName: fullName.trim(),
          city: city.trim(),
          capabilities,
        }),
      );
    }
    appToast.info('Capabilities saved', 'Next: register your vehicle.');
    router.push('/vehicle-registration');
  }

  return (
    <AuthCard>
      <AuthHeader
        badge="Step 2 of 3"
        title="Service Capabilities"
        subtitle="Choose whether you want to accept delivery jobs, passenger rides, or both."
      />
      <Card.Content>
        <Form onSubmit={handleNext} className="flex flex-col gap-4">
          <AuthErrorMessage message={error} />
          <AppInput
            name="fullName"
            label="Full Legal Name"
            placeholder="Alex Driver"
            isRequired
            value={fullName}
            onChange={setFullName}
          />
          <AppInput
            name="city"
            label="Service City"
            placeholder="Bengaluru"
            isRequired
            value={city}
            onChange={setCity}
          />
          <Surface
            variant="secondary"
            className="flex flex-col gap-2 rounded-xl border border-border p-3.5"
          >
            <Label className="text-sm font-medium text-foreground">Service Capabilities</Label>
            <AppCheckbox
              label="Delivery Partner (Food, Groceries & Store Orders)"
              isSelected={canDeliver}
              onChange={setCanDeliver}
            />
            <AppCheckbox
              label="Passenger Ride Partner (On-Demand Rides)"
              isSelected={canRide}
              onChange={setCanRide}
            />
          </Surface>
          <AppButton type="submit" variant="primary" className="w-full">
            Continue to Vehicle Registration
          </AppButton>
        </Form>
      </Card.Content>
    </AuthCard>
  );
}
