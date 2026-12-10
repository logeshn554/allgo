import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, RefreshControl, ScrollView, Text, View } from 'react-native';
import { Button, Card, Input } from 'heroui-native';
import { PARCEL_SIZES, type ParcelSize } from '@org/constants';
import {
  AppEmptyState,
  BrandHeader,
  DriverInfoCard,
  SegmentedControl,
  detectCurrentLocation,
  geocodeAddress,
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

async function geocodePlace(query: string): Promise<{ lat: number; lng: number } | null> {
  const result = await geocodeAddress(query);
  return result ? { lat: result.latitude, lng: result.longitude } : null;
}

export default function CustomerParcelScreen() {
  const { showToast } = useToast();
  const [pickupAddress, setPickupAddress] = useState('');
  const [dropoffAddress, setDropoffAddress] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [recipientPhone, setRecipientPhone] = useState('');
  const [packageDescription, setPackageDescription] = useState('');
  const [packageSize, setPackageSize] = useState<ParcelSize>(PARCEL_SIZES.SMALL);
  const [paymentMethod, setPaymentMethod] = useState<'online' | 'cod'>('online');
  const [estimate, setEstimate] = useState<ParcelEstimateResponse | null>(null);
  const [estimating, setEstimating] = useState(false);
  const [parcels, setParcels] = useState<ParcelItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const parcelKeyRef = useRef(`parcel-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);

  const loadParcels = useCallback(async () => {
    try {
      const list = await mobileCustomerApi.request<ParcelItem[]>('/orders/parcels/mine').catch(() => []);
      setParcels(list);
    } catch {
      // Non-fatal
    }
  }, []);

  useEffect(() => {
    setLoading(true);
    void loadParcels().finally(() => setLoading(false));
  }, [loadParcels]);

  useLivePolling(
    loadParcels,
    15_000,
    parcels.some((p) => p.status !== 'delivered' && p.status !== 'cancelled'),
  );

  const handleEstimateParcel = async () => {
    if (!pickupAddress.trim() || !dropoffAddress.trim()) {
      showToast({
        title: 'Addresses required',
        description: 'Enter both pickup and dropoff addresses to get a price estimate.',
        tone: 'warning',
      });
      return;
    }
    setEstimating(true);
    try {
      const pickupCoords = await geocodePlace(pickupAddress.trim());
      const dropoffCoords = await geocodePlace(dropoffAddress.trim());
      if (!pickupCoords || !dropoffCoords) {
        showToast({
          title: 'Locations not found',
          description: 'Enter more specific pickup and dropoff addresses.',
          tone: 'warning',
        });
        return;
      }
      const est = await mobileCustomerApi.request<ParcelEstimateResponse>('/orders/parcels/estimate', {
        method: 'POST',
        body: JSON.stringify({
          pickupLatitude: pickupCoords.lat,
          pickupLongitude: pickupCoords.lng,
          dropoffLatitude: dropoffCoords.lat,
          dropoffLongitude: dropoffCoords.lng,
          packageSize,
        }),
      });
      setEstimate(est);
    } catch (err) {
      showToast({
        title: 'Estimate failed',
        description: err instanceof Error ? err.message : 'Unable to estimate parcel fee',
        tone: 'danger',
      });
    } finally {
      setEstimating(false);
    }
  };

  const handleRequestParcel = async () => {
    if (
      !pickupAddress.trim() ||
      !dropoffAddress.trim() ||
      !recipientName.trim() ||
      recipientPhone.trim().length < 7
    ) {
      showToast({
        title: 'Recipient details required',
        description: 'Enter pickup, dropoff, recipient name, and a valid phone number.',
        tone: 'warning',
      });
      return;
    }

    setSubmitting(true);
    try {
      const [pickupCoords, dropoffCoords] = await Promise.all([
        geocodePlace(pickupAddress.trim()),
        geocodePlace(dropoffAddress.trim()),
      ]);
      if (!pickupCoords || !dropoffCoords) {
        showToast({
          title: 'Locations not found',
          description: 'Enter more specific pickup and dropoff addresses.',
          tone: 'warning',
        });
        return;
      }

      const est = await mobileCustomerApi
        .request<ParcelEstimateResponse>('/orders/parcels/estimate', {
          method: 'POST',
          body: JSON.stringify({
            pickupLatitude: pickupCoords.lat,
            pickupLongitude: pickupCoords.lng,
            dropoffLatitude: dropoffCoords.lat,
            dropoffLongitude: dropoffCoords.lng,
            packageSize,
          }),
        })
        .catch(() => null);
      if (est) setEstimate(est);

      await mobileCustomerApi.request('/orders/parcels/request', {
        method: 'POST',
        body: JSON.stringify({
          pickupAddress: pickupAddress.trim(),
          dropoffAddress: dropoffAddress.trim(),
          pickupLatitude: pickupCoords.lat,
          pickupLongitude: pickupCoords.lng,
          dropoffLatitude: dropoffCoords.lat,
          dropoffLongitude: dropoffCoords.lng,
          recipientName: recipientName.trim(),
          recipientPhone: recipientPhone.trim(),
          packageSize,
          paymentMethod,
          packageDescription: packageDescription.trim() || undefined,
          idempotencyKey: parcelKeyRef.current,
        }),
      });
      parcelKeyRef.current = `parcel-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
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
          <View className="flex-row items-center justify-between gap-2">
            <Text className="text-base font-bold text-foreground">Send a Package</Text>
            <Button
              size="sm"
              variant="ghost"
              onPress={async () => {
                const loc = await detectCurrentLocation();
                if (loc?.displayName) {
                  setPickupAddress(loc.displayName);
                  showToast({ title: 'Pickup GPS detected', tone: 'success' });
                } else {
                  showToast({ title: 'GPS unavailable', description: 'Enter pickup address manually.', tone: 'warning' });
                }
              }}
            >
              <Button.Label>Use GPS</Button.Label>
            </Button>
          </View>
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
              <Text className="text-base font-extrabold text-accent">₹{estimate.estimatedFee}</Text>
            </View>
          ) : null}

          <SegmentedControl
            value={paymentMethod}
            onChange={(v) => setPaymentMethod(v as 'online' | 'cod')}
            options={[
              { value: 'online', label: 'Online' },
              { value: 'cod', label: 'Cash (COD)' },
            ]}
          />

          <View className="flex-row gap-2">
            <Button
              className="flex-1 rounded-full"
              variant="secondary"
              isDisabled={estimating || submitting}
              onPress={() => void handleEstimateParcel()}
            >
              <Button.Label>{estimating ? 'Estimating...' : 'Get Price'}</Button.Label>
            </Button>
            <Button
              className="flex-1 rounded-full"
              isDisabled={submitting}
              onPress={() => void handleRequestParcel()}
            >
              <Button.Label>{submitting ? 'Booking...' : 'Book Pickup →'}</Button.Label>
            </Button>
          </View>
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
                    parcel.driver.latitude !== null &&
                    parcel.driver.latitude !== undefined &&
                    parcel.driver.longitude !== null &&
                    parcel.driver.longitude !== undefined
                      ? `Live GPS: ${parcel.driver.latitude.toFixed(4)}, ${parcel.driver.longitude.toFixed(4)}`
                      : 'AllGo Courier Partner'
                  }
                />
              ) : null}
              {['pending_assignment', 'offered', 'accepted'].includes(parcel.status) ? (
                <Button
                  size="sm"
                  variant="danger"
                  isDisabled={cancellingId === parcel.id}
                  onPress={() => {
                    Alert.alert('Cancel Parcel', 'Are you sure you want to cancel this parcel pickup?', [
                      { text: 'Keep', style: 'cancel' },
                      {
                        text: 'Cancel Parcel',
                        style: 'destructive',
                        onPress: () => {
                          setCancellingId(parcel.id);
                          void mobileCustomerApi
                            .request(`/orders/parcels/${parcel.id}/cancel`, { method: 'POST' })
                            .then(async () => {
                              showToast({ title: 'Parcel cancelled', tone: 'info' });
                              await loadParcels();
                            })
                            .catch((err) => {
                              showToast({
                                title: 'Cancel failed',
                                description:
                                  err instanceof Error ? err.message : 'Unable to cancel parcel',
                                tone: 'danger',
                              });
                            })
                            .finally(() => setCancellingId(null));
                        },
                      },
                    ]);
                  }}
                >
                  <Button.Label>
                    {cancellingId === parcel.id ? 'Cancelling...' : 'Cancel Parcel'}
                  </Button.Label>
                </Button>
              ) : null}
            </View>
          ))}
        </View>
      )}
    </ScrollView>
  );
}
