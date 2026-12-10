import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, Text, View } from 'react-native';
import { Button, Card, Input } from 'heroui-native';
import { PARCEL_SIZES, type ParcelSize } from '@org/constants';
import {
  AppEmptyState,
  BrandHeader,
  DriverInfoCard,
  useLivePolling,
  useToast,
} from '@org/ui-mobile';
import { mobileCustomerApi } from '../../lib/auth';

interface ParcelEstimateResponse {
  distanceKm: number;
  estimatedMinutes: number;
  estimatedFee: string;
  currency: string;
}

interface ParcelItem {
  id: string;
  status: string;
  estimatedDistanceKm: number;
  payoutAmount: string;
  currency: string;
  pickupAddress: string;
  dropoffAddress: string;
  createdAt: string;
  driver?: {
    name: string;
    latitude?: number | null;
    longitude?: number | null;
  } | null;
}

const SIZE_OPTIONS: Array<{ key: ParcelSize; label: string }> = [
  { key: PARCEL_SIZES.DOCUMENT, label: 'Document' },
  { key: PARCEL_SIZES.SMALL, label: 'Small (<5 kg)' },
  { key: PARCEL_SIZES.MEDIUM, label: 'Medium (<12 kg)' },
  { key: PARCEL_SIZES.LARGE, label: 'Large (<25 kg)' },
];

export default function CustomerParcelScreen() {
  const { showToast } = useToast();
  const [pickupAddress, setPickupAddress] = useState('RS Puram, Coimbatore');
  const [dropoffAddress, setDropoffAddress] = useState('Gandhipuram, Coimbatore');
  const [recipientName, setRecipientName] = useState('');
  const [recipientPhone, setRecipientPhone] = useState('');
  const [packageDescription, setPackageDescription] = useState('');
  const [packageSize, setPackageSize] = useState<ParcelSize>(PARCEL_SIZES.SMALL);
  const [estimate, setEstimate] = useState<ParcelEstimateResponse | null>(null);
  const [parcels, setParcels] = useState<ParcelItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const pickupLat = 11.0168;
  const pickupLng = 76.9558;
  const dropoffLat = 11.0315;
  const dropoffLng = 76.9682;

  const loadParcels = useCallback(async () => {
    try {
      const [est, list] = await Promise.all([
        mobileCustomerApi
          .request<ParcelEstimateResponse>('/parcels/estimate', {
            method: 'POST',
            body: JSON.stringify({
              pickupLatitude: pickupLat,
              pickupLongitude: pickupLng,
              dropoffLatitude: dropoffLat,
              dropoffLongitude: dropoffLng,
              packageSize,
            }),
          })
          .catch(() => null),
        mobileCustomerApi.request<ParcelItem[]>('/parcels/mine').catch(() => []),
      ]);
      if (est) setEstimate(est);
      setParcels(list);
    } catch {
      // Non-fatal
    }
  }, [packageSize]);

  useEffect(() => {
    setLoading(true);
    void loadParcels().finally(() => setLoading(false));
  }, [loadParcels]);

  useLivePolling(loadParcels, 6_000, true);

  const handleRequestParcel = async () => {
    if (!pickupAddress.trim() || !dropoffAddress.trim() || !recipientName.trim() || recipientPhone.trim().length < 7) {
      showToast({
        title: 'Recipient details required',
        description: 'Enter pickup, dropoff, recipient name, and a valid phone number.',
        tone: 'warning',
      });
      return;
    }

    setSubmitting(true);
    try {
      await mobileCustomerApi.request('/parcels/request', {
        method: 'POST',
        body: JSON.stringify({
          pickupAddress: pickupAddress.trim(),
          dropoffAddress: dropoffAddress.trim(),
          pickupLatitude: pickupLat,
          pickupLongitude: pickupLng,
          dropoffLatitude: dropoffLat,
          dropoffLongitude: dropoffLng,
          recipientName: recipientName.trim(),
          recipientPhone: recipientPhone.trim(),
          packageSize,
          packageDescription: packageDescription.trim() || undefined,
        }),
      });
      showToast({
        title: 'Parcel pickup requested',
        description: 'Nearby AllGo drivers have been notified.',
        tone: 'success',
      });
      setRecipientName('');
      setRecipientPhone('');
      setPackageDescription('');
      await loadParcels();
    } catch (err) {
      showToast({
        title: 'Parcel request failed',
        description: err instanceof Error ? err.message : 'Unable to book parcel pickup',
        tone: 'danger',
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator size="large" />
      </View>
    );
  }

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerClassName="gap-4 p-4 pb-10"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={async () => {
            setRefreshing(true);
            await loadParcels();
            setRefreshing(false);
          }}
        />
      }
    >
      <BrandHeader subtitle="EXPRESS PARCEL & COURIER" />

      <Card className="rounded-3xl border border-border bg-surface p-4">
        <View className="gap-3">
          <Text className="text-base font-bold text-foreground">Send a Package</Text>
          <Input
            value={pickupAddress}
            onChangeText={setPickupAddress}
            placeholder="Pickup address"
          />
          <Input
            value={dropoffAddress}
            onChangeText={setDropoffAddress}
            placeholder="Dropoff address"
          />
          <Input
            value={recipientName}
            onChangeText={setRecipientName}
            placeholder="Recipient full name"
          />
          <Input
            value={recipientPhone}
            onChangeText={setRecipientPhone}
            keyboardType="phone-pad"
            placeholder="Recipient mobile number"
          />
          <Input
            value={packageDescription}
            onChangeText={setPackageDescription}
            placeholder="Package note (e.g. Keys, Documents, Fragile)"
          />

          <View className="flex-row flex-wrap gap-2 pt-1">
            {SIZE_OPTIONS.map((opt) => {
              const selected = packageSize === opt.key;
              return (
                <Button
                  key={opt.key}
                  size="sm"
                  variant={selected ? 'primary' : 'secondary'}
                  className="rounded-full"
                  onPress={() => setPackageSize(opt.key)}
                >
                  <Button.Label>{opt.label}</Button.Label>
                </Button>
              );
            })}
          </View>

          {estimate ? (
            <View className="flex-row items-center justify-between rounded-2xl bg-background px-3.5 py-2.5">
              <Text className="text-xs font-medium text-muted">
                Est. {estimate.distanceKm.toFixed(1)} km • ~{estimate.estimatedMinutes} mins
              </Text>
              <Text className="text-base font-extrabold text-accent">
                ₹{estimate.estimatedFee}
              </Text>
            </View>
          ) : null}

          <Button
            className="rounded-full"
            isDisabled={submitting}
            onPress={() => void handleRequestParcel()}
          >
            <Button.Label>
              {submitting ? 'Booking Pickup...' : 'Book Parcel Pickup →'}
            </Button.Label>
          </Button>
        </View>
      </Card>

      <Text className="text-base font-bold text-foreground">Your Parcel Deliveries</Text>
      {parcels.length === 0 ? (
        <AppEmptyState
          title="No parcels sent yet"
          description="Send keys, documents, or packages across town with live AllGo tracking."
        />
      ) : (
        <View className="gap-3">
          {parcels.map((parcel) => (
            <View
              key={parcel.id}
              className="gap-2.5 rounded-3xl border border-border bg-surface p-4 shadow-sm"
            >
              <View className="flex-row items-center justify-between">
                <Text className="text-sm font-bold text-foreground">
                  Parcel #{parcel.id.slice(0, 8).toUpperCase()}
                </Text>
                <View className="rounded-full bg-accent/15 px-2.5 py-0.5">
                  <Text className="text-[11px] font-semibold text-accent uppercase">
                    {parcel.status.replace(/_/g, ' ')}
                  </Text>
                </View>
              </View>
              <Text className="text-xs text-muted" numberOfLines={2}>
                {parcel.pickupAddress}
              </Text>
              <Text className="text-xs font-medium text-foreground" numberOfLines={2}>
                → {parcel.dropoffAddress}
              </Text>
              {parcel.driver ? (
                <DriverInfoCard
                  name={parcel.driver.name}
                  vehicleLabel={
                    parcel.driver.latitude != null && parcel.driver.longitude != null
                      ? `Live GPS: ${parcel.driver.latitude.toFixed(4)}, ${parcel.driver.longitude.toFixed(4)}`
                      : 'AllGo Courier Partner'
                  }
                />
              ) : null}
            </View>
          ))}
        </View>
      )}
    </ScrollView>
  );
}
