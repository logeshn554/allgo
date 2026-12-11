'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Card, Form } from '@heroui/react';
import { PARTNER_CAPABILITIES } from '@org/constants';
import {
  AppButton,
  AppInput,
  AppSelect,
  AuthCard,
  AuthErrorMessage,
  AuthHeader,
  appToast,
  detectCurrentLocation,
  isValidGeoPoint,
  resolveCoordinatesFromAddress,
} from '@org/ui-web';
import { driverApi } from '../../../lib/auth';

const VEHICLE_TYPE_OPTIONS = [
  { value: 'bicycle', label: 'Bicycle' },
  { value: 'scooter', label: 'Scooter' },
  { value: 'motorcycle', label: 'Motorcycle' },
  { value: 'car', label: 'Car / Sedan' },
  { value: 'van', label: 'Van / Tempo' },
] as const;

export default function VehicleRegistrationPage() {
  const router = useRouter();
  const [vehicleType, setVehicleType] = useState<string>('car');
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [make, setMake] = useState('');
  const [model, setModel] = useState('');
  const [color, setColor] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (registrationNumber.trim().length < 4) {
      setError('Enter a valid vehicle registration number.');
      return;
    }
    if (!make.trim() || !model.trim()) {
      setError('Vehicle make and model are required.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const saved =
        typeof window !== 'undefined'
          ? (JSON.parse(sessionStorage.getItem('allgo_partner_onboarding') || '{}') as {
              fullName?: string;
              city?: string;
              serviceLatitude?: number;
              serviceLongitude?: number;
              capabilities?: string[];
            })
          : {};

      let city = saved.city?.trim() || '';
      let serviceLatitude = saved.serviceLatitude;
      let serviceLongitude = saved.serviceLongitude;

      if (!isValidGeoPoint(serviceLatitude, serviceLongitude)) {
        const resolved = city
          ? await resolveCoordinatesFromAddress({ city })
          : await detectCurrentLocation();
        if (!resolved) {
          setError('Service location could not be resolved. Please go back and set your service city.');
          return;
        }
        serviceLatitude = resolved.latitude;
        serviceLongitude = resolved.longitude;
        if (!city && resolved.city) {
          city = resolved.city;
        }
      }

      if (!city) {
        setError('Service city is missing. Please complete Step 2 first.');
        return;
      }

      await driverApi.post('/partners/onboard', {
        fullName: saved.fullName || 'Mobility Partner',
        city,
        serviceLatitude,
        serviceLongitude,
        capabilities: saved.capabilities || [
          PARTNER_CAPABILITIES.DELIVERY,
          PARTNER_CAPABILITIES.RIDE,
        ],
        vehicle: {
          vehicleType,
          make: make.trim(),
          model: model.trim(),
          registrationNumber: registrationNumber.trim().toUpperCase(),
          color: color.trim() || undefined,
        },
      });
      appToast.success('Vehicle registered', 'Application submitted for verification.');
      router.replace('/document-verification');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to register vehicle');
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthCard>
      <AuthHeader
        badge="Step 3 of 3"
        title="Vehicle Registration"
        subtitle="Register your primary vehicle for deliveries or passenger rides."
      />
      <Card.Content>
        <Form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <AuthErrorMessage message={error} />
          <AppSelect
            label="Vehicle Type"
            value={vehicleType}
            onChange={setVehicleType}
            options={VEHICLE_TYPE_OPTIONS}
            isDisabled={loading}
          />
          <AppInput
            name="registrationNumber"
            label="Registration Plate Number"
            placeholder="Enter plate number"
            isRequired
            isDisabled={loading}
            value={registrationNumber}
            onChange={setRegistrationNumber}
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <AppInput
              name="make"
              label="Vehicle Make"
              placeholder="e.g. Honda"
              isRequired
              isDisabled={loading}
              value={make}
              onChange={setMake}
            />
            <AppInput
              name="model"
              label="Vehicle Model"
              placeholder="e.g. Activa"
              isRequired
              isDisabled={loading}
              value={model}
              onChange={setModel}
            />
            <AppInput
              name="color"
              label="Color"
              placeholder="e.g. White"
              isDisabled={loading}
              value={color}
              onChange={setColor}
            />
          </div>
          <AppButton
            type="submit"
            variant="primary"
            isLoading={loading}
            loadingText="Submitting..."
            className="w-full"
          >
            Submit Partner Application
          </AppButton>
        </Form>
      </Card.Content>
    </AuthCard>
  );
}
