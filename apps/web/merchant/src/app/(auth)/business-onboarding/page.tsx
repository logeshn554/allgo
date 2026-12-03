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
  appToast,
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
  const [city, setCity] = useState('Bengaluru');
  const [state, setState] = useState('Karnataka');
  const [postalCode, setPostalCode] = useState('560001');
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
    setError(null);
    setLoading(true);
    try {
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
        latitude: 12.9716,
        longitude: 77.5946,
        serviceRadiusKm: 8,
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
            placeholder="Priya Sharma"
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
            placeholder="AllGo Kitchens"
            isRequired
            isDisabled={loading}
            value={businessName}
            onChange={setBusinessName}
          />
          <AppInput
            name="storeName"
            label="Primary Store / Branch Name"
            placeholder="Indiranagar Flagship"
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
          <AppInput
            name="addressLine1"
            label="Business Address"
            placeholder="100 Feet Road, Indiranagar"
            isRequired
            isDisabled={loading}
            value={addressLine1}
            onChange={setAddressLine1}
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <AppInput
              name="city"
              label="City"
              isRequired
              isDisabled={loading}
              value={city}
              onChange={setCity}
            />
            <AppInput
              name="state"
              label="State"
              isRequired
              isDisabled={loading}
              value={state}
              onChange={setState}
            />
            <AppInput
              name="postalCode"
              label="Postal Code"
              isRequired
              isDisabled={loading}
              value={postalCode}
              onChange={setPostalCode}
            />
          </div>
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
