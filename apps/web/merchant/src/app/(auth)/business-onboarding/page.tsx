'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Card, Form } from '@heroui/react';
import { MERCHANT_BUSINESS_TYPES } from '@org/constants';
import {
  AppButton,
  AppInput,
  AppSelect,
  AuthCard,
  AuthErrorMessage,
  AuthHeader,
  MapPreview,
  appToast,
  detectCurrentLocation,
  resolveCoordinatesFromAddress,
} from '@org/ui-web';
import { merchantApi } from '../../../lib/auth';

const BUSINESS_TYPE_OPTIONS = [
  { value: MERCHANT_BUSINESS_TYPES.RESTAURANT, label: 'Restaurant' },
  { value: MERCHANT_BUSINESS_TYPES.HOME_KITCHEN, label: 'Home Kitchen' },
  { value: MERCHANT_BUSINESS_TYPES.INDEPENDENT_STORE, label: 'Independent Store' },
  { value: MERCHANT_BUSINESS_TYPES.BRAND, label: 'Brand' },
  { value: MERCHANT_BUSINESS_TYPES.MULTI_BRANCH, label: 'Multi-Branch Store' },
  { value: MERCHANT_BUSINESS_TYPES.INDIVIDUAL_SELLER, label: 'Individual Seller' },
] as const;

export default function BusinessOnboardingPage() {
  const router = useRouter();
  const [ownerName, setOwnerName] = useState('');
  const [businessType, setBusinessType] = useState<string>(MERCHANT_BUSINESS_TYPES.RESTAURANT);
  const [businessName, setBusinessName] = useState('');
  const [storeName, setStoreName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [addressLine1, setAddressLine1] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [serviceRadiusKm, setServiceRadiusKm] = useState('');
  const [coordinates, setCoordinates] = useState<{ latitude: number; longitude: number } | null>(
    null,
  );
  const [locating, setLocating] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const raw = sessionStorage.getItem('allgo_merchant_owner_draft');
      if (!raw) return;
      const draft = JSON.parse(raw) as { displayName?: string; contactEmail?: string };
      if (draft.displayName) setOwnerName(draft.displayName);
      if (draft.contactEmail) setContactEmail(draft.contactEmail);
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
        setError('Unable to detect GPS location. Enter your store address manually.');
        return;
      }
      setCoordinates({ latitude: detected.latitude, longitude: detected.longitude });
      if (detected.addressLine1) setAddressLine1(detected.addressLine1);
      if (detected.city) setCity(detected.city);
      if (detected.state) setState(detected.state);
      if (detected.postalCode) setPostalCode(detected.postalCode);
      appToast.success('Store location detected', detected.city || detected.displayName);
    } finally {
      setLocating(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (ownerName.trim().length < 2) {
      setError('Owner full name is required.');
      return;
    }
    if (businessName.trim().length < 2 || storeName.trim().length < 2) {
      setError('Business name and store name are required.');
      return;
    }
    if (!addressLine1.trim() || !city.trim()) {
      setError('Store address and city are required.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      let resolved = coordinates;
      if (!resolved) {
        const geocoded = await resolveCoordinatesFromAddress({
          addressLine1,
          city,
          state,
          postalCode,
        });
        if (!geocoded) {
          setError('Could not resolve store coordinates. Use Current GPS or verify your address.');
          return;
        }
        resolved = { latitude: geocoded.latitude, longitude: geocoded.longitude };
        setCoordinates(resolved);
      }
      await merchantApi.post('/merchants/onboard', {
        ownerName: ownerName.trim(),
        businessType,
        businessName: businessName.trim(),
        storeName: storeName.trim(),
        contactEmail: contactEmail.trim() || undefined,
        addressLine1: addressLine1.trim(),
        city: city.trim(),
        state: state.trim(),
        postalCode: postalCode.trim(),
        latitude: resolved.latitude,
        longitude: resolved.longitude,
        serviceRadiusKm: Math.min(50, Math.max(1, Number(serviceRadiusKm) || 8)),
      });
      appToast.success('Business submitted', 'Your business is now pending verification.');
      router.replace('/business-verification');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit business onboarding');
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthCard className="max-w-lg">
      <AuthHeader
        badge="Step 2 of 2"
        title="Business Onboarding"
        subtitle="Set up your brand, store, restaurant, or home kitchen profile."
      />
      <Card.Content>
        <Form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <AuthErrorMessage message={error} />
          <AppInput
            name="ownerName"
            label="Owner Full Name"
            placeholder="Enter owner name"
            isRequired
            isDisabled={loading}
            value={ownerName}
            onChange={setOwnerName}
          />
          <AppSelect
            label="Business Type"
            value={businessType}
            onChange={setBusinessType}
            options={BUSINESS_TYPE_OPTIONS}
            isDisabled={loading}
          />
          <AppInput
            name="businessName"
            label="Brand / Business Name"
            placeholder="Enter brand or business name"
            isRequired
            isDisabled={loading}
            value={businessName}
            onChange={setBusinessName}
          />
          <AppInput
            name="storeName"
            label="Primary Store / Branch Name"
            placeholder="Enter branch or store name"
            isRequired
            isDisabled={loading}
            value={storeName}
            onChange={setStoreName}
          />
          <AppInput
            name="contactEmail"
            type="email"
            label="Business Contact Email"
            placeholder="orders@merchant.com"
            isDisabled={loading}
            value={contactEmail}
            onChange={setContactEmail}
          />
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted">Store Location</span>
            <AppButton
              size="sm"
              variant="secondary"
              isLoading={locating}
              loadingText="Locating..."
              isDisabled={loading}
              onPress={() => void handleDetectLocation()}
            >
              Use Current GPS
            </AppButton>
          </div>
          <AppInput
            name="addressLine1"
            label="Business Address"
            placeholder="Enter street address or landmark"
            isRequired
            isDisabled={loading}
            value={addressLine1}
            onChange={(val) => {
              setAddressLine1(val);
              setCoordinates(null);
            }}
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <AppInput
              name="city"
              label="City"
              placeholder="Enter city"
              isRequired
              isDisabled={loading}
              value={city}
              onChange={(val) => {
                setCity(val);
                setCoordinates(null);
              }}
            />
            <AppInput
              name="state"
              label="State"
              placeholder="Enter state"
              isRequired
              isDisabled={loading}
              value={state}
              onChange={(val) => {
                setState(val);
                setCoordinates(null);
              }}
            />
            <AppInput
              name="postalCode"
              label="Postal Code"
              placeholder="Postal code"
              isRequired
              isDisabled={loading}
              value={postalCode}
              onChange={setPostalCode}
            />
          </div>
          <AppInput
            name="serviceRadiusKm"
            type="number"
            label="Delivery Service Radius (km)"
            placeholder="e.g. 8"
            isDisabled={loading}
            value={serviceRadiusKm}
            onChange={setServiceRadiusKm}
          />
          {coordinates ? (
            <MapPreview
              point={coordinates}
              label={[storeName || addressLine1, city].filter(Boolean).join(', ') || 'Store Location'}
              compact
            />
          ) : null}
          <AppButton
            type="submit"
            variant="primary"
            isLoading={loading}
            loadingText="Submitting..."
            className="w-full"
          >
            Submit for Verification
          </AppButton>
        </Form>
      </Card.Content>
    </AuthCard>
  );
}
