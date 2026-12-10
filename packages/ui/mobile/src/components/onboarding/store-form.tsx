import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import {
  detectCurrentLocation,
  resolveCoordinatesFromAddress,
} from '@org/app-core';
import { Button } from 'heroui-native/button';
import { MapPreview } from '../location/map-preview';

export interface StoreFormValues {
  storeName: string;
  addressLine1: string;
  city: string;
  state?: string;
  postalCode: string;
  latitude?: number;
  longitude?: number;
  serviceRadiusKm?: number;
}

export interface StoreFormProps {
  initialValues?: Partial<StoreFormValues>;
  onSubmit: (values: StoreFormValues) => void;
  isSubmitting?: boolean;
}

export function StoreForm({ initialValues, onSubmit, isSubmitting = false }: StoreFormProps) {
  const [storeName, setStoreName] = useState(initialValues?.storeName ?? '');
  const [addressLine1, setAddressLine1] = useState(initialValues?.addressLine1 ?? '');
  const [city, setCity] = useState(initialValues?.city ?? '');
  const [stateName, setStateName] = useState(initialValues?.state ?? '');
  const [postalCode, setPostalCode] = useState(initialValues?.postalCode ?? '');
  const [serviceRadiusKm, setServiceRadiusKm] = useState(
    initialValues?.serviceRadiusKm ? String(initialValues.serviceRadiusKm) : '',
  );
  const [coordinates, setCoordinates] = useState<{ latitude: number; longitude: number } | null>(
    initialValues?.latitude && initialValues?.longitude
      ? { latitude: initialValues.latitude, longitude: initialValues.longitude }
      : null,
  );
  const [locating, setLocating] = useState(false);
  const [resolving, setResolving] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);

  const handleDetectGps = async () => {
    setLocating(true);
    setLocationError(null);
    try {
      const detected = await detectCurrentLocation();
      if (!detected) {
        setLocationError('Unable to detect GPS. Enter your store address manually.');
        return;
      }
      setCoordinates({ latitude: detected.latitude, longitude: detected.longitude });
      if (detected.addressLine1) setAddressLine1(detected.addressLine1);
      if (detected.city) setCity(detected.city);
      if (detected.state) setStateName(detected.state);
      if (detected.postalCode) setPostalCode(detected.postalCode);
    } finally {
      setLocating(false);
    }
  };

  const handleSave = async () => {
    setLocationError(null);
    let resolved = coordinates;
    if (!resolved) {
      setResolving(true);
      try {
        const geocoded = await resolveCoordinatesFromAddress({
          addressLine1,
          city,
          state: stateName,
          postalCode,
        });
        if (!geocoded) {
          setLocationError('Could not locate this address. Tap Use Current GPS or check your city.');
          return;
        }
        resolved = { latitude: geocoded.latitude, longitude: geocoded.longitude };
        setCoordinates(resolved);
      } finally {
        setResolving(false);
      }
    }
    onSubmit({
      storeName: storeName.trim(),
      addressLine1: addressLine1.trim(),
      city: city.trim(),
      state: stateName.trim() || undefined,
      postalCode: postalCode.trim(),
      latitude: resolved.latitude,
      longitude: resolved.longitude,
      serviceRadiusKm: Math.min(50, Math.max(1, Number(serviceRadiusKm) || 5)),
    });
  };

  return (
    <View className="gap-3">
      <View className="gap-1">
        <Text className="text-xs font-medium text-muted">Store Name</Text>
        <TextInput
          value={storeName}
          onChangeText={setStoreName}
          placeholder="Store branch name"
          className="border-border min-h-11 rounded-xl border bg-surface px-3 text-sm text-foreground"
        />
      </View>

      <View className="flex-row items-center justify-between gap-2">
        <Text className="text-xs font-medium text-muted">Store Location</Text>
        <Button size="sm" variant="secondary" isDisabled={locating || isSubmitting} onPress={() => void handleDetectGps()}>
          {locating ? 'Locating...' : 'Use Current GPS'}
        </Button>
      </View>

      <View className="gap-1">
        <Text className="text-xs font-medium text-muted">Address</Text>
        <TextInput
          value={addressLine1}
          onChangeText={(val) => {
            setAddressLine1(val);
            setCoordinates(null);
          }}
          placeholder="Street address"
          className="border-border min-h-11 rounded-xl border bg-surface px-3 text-sm text-foreground"
        />
      </View>
      <View className="flex-row gap-2">
        <TextInput
          value={city}
          onChangeText={(val) => {
            setCity(val);
            setCoordinates(null);
          }}
          placeholder="City"
          className="border-border min-h-11 flex-1 rounded-xl border bg-surface px-3 text-sm text-foreground"
        />
        <TextInput
          value={stateName}
          onChangeText={(val) => {
            setStateName(val);
            setCoordinates(null);
          }}
          placeholder="State"
          className="border-border min-h-11 flex-1 rounded-xl border bg-surface px-3 text-sm text-foreground"
        />
      </View>
      <View className="flex-row gap-2">
        <TextInput
          value={postalCode}
          onChangeText={setPostalCode}
          placeholder="Postal code"
          className="border-border min-h-11 flex-1 rounded-xl border bg-surface px-3 text-sm text-foreground"
        />
        <TextInput
          value={serviceRadiusKm}
          onChangeText={setServiceRadiusKm}
          placeholder="Radius (km)"
          keyboardType="numeric"
          className="border-border min-h-11 w-32 rounded-xl border bg-surface px-3 text-sm text-foreground"
        />
      </View>

      {locationError ? <Text className="text-xs text-danger">{locationError}</Text> : null}

      {coordinates ? (
        <MapPreview
          point={coordinates}
          label={[storeName || addressLine1, city].filter(Boolean).join(', ') || 'Store Location'}
          compact
        />
      ) : null}

      <Button
        isDisabled={isSubmitting || resolving || !storeName.trim() || !addressLine1.trim() || !city.trim()}
        onPress={() => void handleSave()}
      >
        {resolving ? 'Locating store...' : 'Save Store'}
      </Button>
    </View>
  );
}
