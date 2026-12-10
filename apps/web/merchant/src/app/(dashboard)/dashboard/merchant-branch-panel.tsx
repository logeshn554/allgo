'use client';

import { useState, type FormEvent } from 'react';
import { Card, Form } from '@heroui/react';
import {
  AppButton,
  AppInput,
  LocationPicker,
  appToast,
  detectCurrentLocation,
  resolveCoordinatesFromAddress,
} from '@org/ui-web';
import { merchantApi } from '../../../lib/auth';

export function MerchantBranchPanel({
  merchantAccountId,
  onCreated,
}: {
  merchantAccountId: string;
  onCreated: () => Promise<void>;
}) {
  const [name, setName] = useState('');
  const [addressLine1, setAddressLine1] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [serviceRadiusKm, setServiceRadiusKm] = useState('');
  const [prepMinutes, setPrepMinutes] = useState('');
  const [pin, setPin] = useState<{ latitude: number; longitude: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleUseGps = async () => {
    setLocating(true);
    try {
      const detected = await detectCurrentLocation();
      if (!detected) {
        appToast.danger('GPS unavailable', 'Allow location access or enter address manually.');
        return;
      }
      setPin({ latitude: detected.latitude, longitude: detected.longitude });
      if (detected.addressLine1) setAddressLine1(detected.addressLine1);
      if (detected.city) setCity(detected.city);
      if (detected.state) setStateName(detected.state);
      if (detected.postalCode) setPostalCode(detected.postalCode);
    } finally {
      setLocating(false);
    }
  };

  async function handleCreateBranch(e: FormEvent) {
    e.preventDefault();
    if (!name.trim() || !addressLine1.trim() || !city.trim() || !stateName.trim() || !postalCode.trim()) {
      appToast.danger('Missing details', 'Fill in branch name, address, city, state, and postal code.');
      return;
    }
    setSubmitting(true);
    try {
      let coords = pin;
      if (!coords) {
        const geo = await resolveCoordinatesFromAddress({
          addressLine1,
          city,
          state: stateName,
          postalCode,
        });
        if (!geo) {
          appToast.danger('Location not found', 'Use Current GPS or verify your branch address.');
          return;
        }
        coords = { latitude: geo.latitude, longitude: geo.longitude };
      }
      await merchantApi.post(`/merchants/${merchantAccountId}/stores`, {
        name: name.trim(),
        addressLine1: addressLine1.trim(),
        city: city.trim(),
        state: stateName.trim(),
        postalCode: postalCode.trim(),
        latitude: coords.latitude,
        longitude: coords.longitude,
        serviceRadiusKm: Math.min(50, Math.max(1, Number(serviceRadiusKm) || 5)),
        preparationTimeMinutes: Math.min(180, Math.max(5, Number(prepMinutes) || 25)),
      });
      setName('');
      setAddressLine1('');
      setCity('');
      setStateName('');
      setPostalCode('');
      setServiceRadiusKm('');
      setPrepMinutes('');
      setPin(null);
      appToast.success('Branch created', 'New store branch added to your account.');
      await onCreated();
    } catch (err) {
      appToast.danger('Create failed', err instanceof Error ? err.message : 'Unable to create branch');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card className="rounded-2xl border border-border bg-surface p-2 shadow-surface sm:p-3">
      <Card.Header>
        <Card.Title className="text-lg font-semibold">Add New Store Branch</Card.Title>
      </Card.Header>
      <Card.Content>
        <Form onSubmit={handleCreateBranch} className="space-y-4">
          <LocationPicker
            value={pin}
            address={addressLine1}
            isLocating={locating}
            onUseCurrentLocation={() => void handleUseGps()}
            onChange={(pt, addr) => {
              setPin(pt);
              if (addr && !addressLine1) setAddressLine1(addr);
            }}
          />
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <AppInput name="branchName" label="Branch Name" placeholder="Downtown Kitchen" isRequired value={name} onChange={setName} />
            <AppInput name="branchAddress" label="Street Address" placeholder="Street & landmark" isRequired value={addressLine1} onChange={setAddressLine1} />
            <AppInput name="branchCity" label="City" placeholder="City" isRequired value={city} onChange={setCity} />
            <AppInput name="branchState" label="State" placeholder="State" isRequired value={stateName} onChange={setStateName} />
          </div>
          <div className="grid items-end gap-3 sm:grid-cols-4">
            <AppInput name="branchPostal" label="Postal Code" placeholder="Postal code" isRequired value={postalCode} onChange={setPostalCode} />
            <AppInput name="branchRadius" type="number" label="Service Radius (km)" placeholder="e.g. 8" value={serviceRadiusKm} onChange={setServiceRadiusKm} />
            <AppInput name="branchPrep" type="number" label="Prep Time (min)" placeholder="e.g. 25" value={prepMinutes} onChange={setPrepMinutes} />
            <AppButton type="submit" variant="primary" isLoading={submitting} loadingText="Adding...">
              Add Branch
            </AppButton>
          </div>
        </Form>
      </Card.Content>
    </Card>
  );
}
