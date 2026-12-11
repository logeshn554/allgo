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
  MapPreview,
  appToast,
  detectCurrentLocation,
  resolveCoordinatesFromAddress,
} from '@org/ui-web';

export default function PartnerOnboardingPage() {
  const router = useRouter();
  const [fullName, setFullName] = useState('');
  const [city, setCity] = useState('');
  const [serviceLocation, setServiceLocation] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);
  const [locating, setLocating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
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

  async function handleDetectLocation() {
    setLocating(true);
    setError(null);
    try {
      const detected = await detectCurrentLocation();
      if (!detected) {
        setError('Unable to detect GPS location. Enter your service city manually.');
        return;
      }
      setServiceLocation({ latitude: detected.latitude, longitude: detected.longitude });
      if (detected.city) setCity(detected.city);
      appToast.success('Service area detected', detected.city || detected.displayName);
    } finally {
      setLocating(false);
    }
  }

  async function handleNext(e: FormEvent) {
    e.preventDefault();
    if (fullName.trim().length < 2) {
      setError('Full name is required.');
      return;
    }
    if (city.trim().length < 2) {
      setError('Enter your service city or use current GPS.');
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
    setSubmitting(true);
    try {
      let resolved = serviceLocation;
      if (!resolved) {
        const geocoded = await resolveCoordinatesFromAddress({ city });
        if (!geocoded) {
          setError('Could not locate this service city. Use Current GPS or check the city name.');
          return;
        }
        resolved = { latitude: geocoded.latitude, longitude: geocoded.longitude };
        setServiceLocation(resolved);
      }
      if (typeof window !== 'undefined') {
        sessionStorage.setItem(
          'allgo_partner_onboarding',
          JSON.stringify({
            fullName: fullName.trim(),
            city: city.trim(),
            serviceLatitude: resolved.latitude,
            serviceLongitude: resolved.longitude,
            capabilities,
          }),
        );
      }
      appToast.info('Capabilities saved', 'Next: register your vehicle.');
      router.push('/vehicle-registration');
    } finally {
      setSubmitting(false);
    }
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
            placeholder="Enter your full name"
            isRequired
            value={fullName}
            onChange={setFullName}
          />
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-muted">Service Area</span>
              <AppButton
                size="sm"
                variant="secondary"
                isLoading={locating}
                loadingText="Locating..."
                onPress={() => void handleDetectLocation()}
              >
                Use Current GPS
              </AppButton>
            </div>
            <AppInput
              name="city"
              label="Service City"
              placeholder="Enter your service city"
              isRequired
              value={city}
              onChange={(val) => {
                setCity(val);
                setServiceLocation(null);
              }}
            />
            {serviceLocation ? (
              <MapPreview point={serviceLocation} label={city.trim() || 'Service Area'} compact />
            ) : null}
          </div>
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
          <AppButton
            type="submit"
            variant="primary"
            isLoading={submitting}
            loadingText="Locating service area..."
            className="w-full"
          >
            Continue to Vehicle Registration
          </AppButton>
        </Form>
      </Card.Content>
    </AuthCard>
  );
}
