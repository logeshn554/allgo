import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Button, Card, Input } from 'heroui-native';
import type { RideTripSummary } from '@org/types';
import {
  AppEmptyState,
  BrandHeader,
  DriverInfoCard,
  SosButton,
  TripStatusCard,
  useLivePolling,
  useToast,
} from '@org/ui-mobile';
import { mobileCustomerApi } from '../../lib/auth';
import { useSession } from '../../store/session';

interface RideCategory {
  id: string;
  name: string;
  vehicleType: string;
  baseFare?: string | number;
}

async function geocodePlace(query: string): Promise<{ lat: number; lng: number } | null> {
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(query)}`,
      { headers: { 'User-Agent': 'AllGoMobile/1.0' } },
    );
    if (!res.ok) return null;
    const rows = (await res.json()) as Array<{ lat?: string; lon?: string }>;
    const lat = Number(rows[0]?.lat);
    const lng = Number(rows[0]?.lon);
    return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
  } catch {
    return null;
  }
}

export default function CustomerRidesScreen() {
  const { deliveryJobId } = useLocalSearchParams<{ deliveryJobId?: string }>();
  const { showToast } = useToast();
  const { identity } = useSession();

  const [categories, setCategories] = useState<RideCategory[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [trips, setTrips] = useState<RideTripSummary[]>([]);
  const [dropoffAddress, setDropoffAddress] = useState('');
  const [pickupAddress, setPickupAddress] = useState('Current Location');
  const [rideEstimate, setRideEstimate] = useState<{
    estimatedFare?: number;
    distanceKm?: number;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const bookingKeyRef = useRef(`ride-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);

  const rawLat = identity?.customerProfile?.defaultLatitude;
  const rawLng = identity?.customerProfile?.defaultLongitude;
  const pickupLat = rawLat !== null && rawLat !== undefined && rawLat !== 0 ? rawLat : 12.9716;
  const pickupLng = rawLng !== null && rawLng !== undefined && rawLng !== 0 ? rawLng : 77.5946;

  const loadData = useCallback(async () => {
    try {
      const [cats, myTrips] = await Promise.all([
        mobileCustomerApi.request<RideCategory[]>('/rides/categories').catch(() => []),
        mobileCustomerApi.request<RideTripSummary[]>('/rides/mine').catch(() => []),
      ]);
      setCategories(cats);
      if (cats[0] && !selectedCategoryId) {
        setSelectedCategoryId(cats[0].id);
      }
      setTrips(myTrips);
    } catch (err) {
      showToast({
        title: 'Unable to load rides',
        description: err instanceof Error ? err.message : 'Please try again',
        tone: 'danger',
      });
    }
  }, [selectedCategoryId, showToast]);

  useEffect(() => {
    setLoading(true);
    void loadData().finally(() => setLoading(false));
  }, [loadData]);

  useLivePolling(loadData, 6_000, true);

  const handleBookRide = async () => {
    if (!selectedCategoryId || dropoffAddress.trim().length < 3) {
      showToast({
        title: 'Destination required',
        description: 'Enter a dropoff address and choose a vehicle category.',
        tone: 'warning',
      });
      return;
    }

    setSubmitting(true);
    try {
      const trimmedPickup = pickupAddress.trim();
      const resolvedPickup =
        !deliveryJobId && trimmedPickup && trimmedPickup.toLowerCase() !== 'current location'
          ? await geocodePlace(trimmedPickup)
          : { lat: pickupLat, lng: pickupLng };
      if (!resolvedPickup) {
        showToast({
          title: 'Pickup not found',
          description: 'Please enter a more specific pickup address or use Current Location.',
          tone: 'warning',
        });
        return;
      }

      const dropoffCoords = await geocodePlace(dropoffAddress.trim());
      if (!dropoffCoords) {
        showToast({
          title: 'Destination not found',
          description: 'Please enter a more specific dropoff address.',
          tone: 'warning',
        });
        return;
      }

      const estimates = await mobileCustomerApi
        .request<Array<{ categoryId: string; totalFare?: number; distanceKm?: number }>>(
          '/rides/estimate',
          {
            method: 'POST',
            body: JSON.stringify({
              pickupLatitude: resolvedPickup.lat,
              pickupLongitude: resolvedPickup.lng,
              dropoffLatitude: dropoffCoords.lat,
              dropoffLongitude: dropoffCoords.lng,
            }),
          },
        )
        .catch(() => []);
      const matchedEst = Array.isArray(estimates)
        ? estimates.find((e) => e.categoryId === selectedCategoryId) ?? estimates[0]
        : null;
      if (matchedEst) {
        setRideEstimate({
          estimatedFare: matchedEst.totalFare,
          distanceKm: matchedEst.distanceKm,
        });
      }

      const idempotencyKey = bookingKeyRef.current;
      if (deliveryJobId) {
        await mobileCustomerApi.request('/rides/handoff', {
          method: 'POST',
          body: JSON.stringify({
            deliveryJobId,
            categoryId: selectedCategoryId,
            dropoffAddress: dropoffAddress.trim(),
            dropoffLatitude: dropoffCoords.lat,
            dropoffLongitude: dropoffCoords.lng,
            paymentMethod: 'cash',
            idempotencyKey,
          }),
        });
        showToast({
          title: 'Handoff ride sent',
          description: 'Your delivery partner has been offered this ride directly.',
          tone: 'success',
        });
      } else {
        await mobileCustomerApi.request('/rides/request', {
          method: 'POST',
          body: JSON.stringify({
            categoryId: selectedCategoryId,
            pickupAddress: pickupAddress.trim() || 'Current Location',
            pickupLatitude: resolvedPickup.lat,
            pickupLongitude: resolvedPickup.lng,
            dropoffAddress: dropoffAddress.trim(),
            dropoffLatitude: dropoffCoords.lat,
            dropoffLongitude: dropoffCoords.lng,
            paymentMethod: 'cash',
            idempotencyKey,
          }),
        });
        showToast({
          title: 'Ride requested',
          description: 'Searching for a nearby AllGo partner.',
          tone: 'success',
        });
      }
      bookingKeyRef.current = `ride-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      setDropoffAddress('');
      await loadData();
    } catch (err) {
      showToast({
        title: 'Booking failed',
        description: err instanceof Error ? err.message : 'Unable to request ride',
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

  const activeTrip = trips.find(
    (t) => t.status !== 'completed' && !t.status.startsWith('cancelled'),
  );

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerClassName="gap-4 p-4 pb-10"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={async () => {
            setRefreshing(true);
            await loadData();
            setRefreshing(false);
          }}
        />
      }
    >
      <BrandHeader
        subtitle={deliveryJobId ? '3-MINUTE SAME-PARTNER HANDOFF' : 'BIKE, AUTO & CAR RIDES'}
      />

      <Card className="rounded-3xl border border-border bg-surface p-4">
        <View className="gap-3">
          <Text className="text-base font-bold text-foreground">
            {deliveryJobId ? 'Book Ride with Same Delivery Partner' : 'Where are you headed?'}
          </Text>
          <Input
            value={pickupAddress}
            onChangeText={setPickupAddress}
            placeholder="Pickup location"
          />
          <Input
            value={dropoffAddress}
            onChangeText={setDropoffAddress}
            placeholder="Enter dropoff destination"
          />
          {rideEstimate?.estimatedFare !== null && rideEstimate?.estimatedFare !== undefined ? (
            <Text className="text-xs font-semibold text-accent">
              Estimated Fare: ₹{rideEstimate.estimatedFare} ({rideEstimate.distanceKm ?? '—'} km)
            </Text>
          ) : null}

          {categories.length > 0 ? (
            <View className="flex-row flex-wrap gap-2">
              {categories.map((cat) => {
                const selected = cat.id === selectedCategoryId;
                return (
                  <Button
                    key={cat.id}
                    variant={selected ? 'primary' : 'secondary'}
                    size="sm"
                    className="rounded-full"
                    onPress={() => setSelectedCategoryId(cat.id)}
                  >
                    <Button.Label>{cat.name}</Button.Label>
                  </Button>
                );
              })}
            </View>
          ) : null}

          <Button
            isDisabled={submitting || !selectedCategoryId}
            onPress={() => void handleBookRide()}
            className="rounded-full"
          >
            <Button.Label>
              {submitting
                ? 'Requesting...'
                : deliveryJobId
                  ? 'Request Same-Partner Ride'
                  : 'Request Ride'}
            </Button.Label>
          </Button>
        </View>
      </Card>

      {activeTrip ? (
        <View className="gap-3">
          <Text className="text-base font-bold text-foreground">Active Ride</Text>
          <TripStatusCard
            trip={activeTrip}
            onCancel={() => {
              void (async () => {
                try {
                  await mobileCustomerApi.request(`/rides/${activeTrip.id}/cancel`, {
                    method: 'POST',
                    body: JSON.stringify({ reason: 'Cancelled by customer' }),
                  });
                  showToast({ title: 'Ride cancelled', tone: 'info' });
                  await loadData();
                } catch (err) {
                  showToast({
                    title: 'Cancel failed',
                    description: err instanceof Error ? err.message : 'Unable to cancel ride',
                    tone: 'danger',
                  });
                }
              })();
            }}
          />
          {(activeTrip as unknown as { startPin?: string | null }).startPin ? (
            <View className="flex-row items-center justify-between rounded-3xl border border-accent/25 bg-accent/10 px-4 py-3">
              <Text className="text-xs font-bold text-foreground uppercase">
                Share Ride Start PIN
              </Text>
              <Text className="text-lg font-extrabold tracking-widest text-accent">
                {(activeTrip as unknown as { startPin: string }).startPin}
              </Text>
            </View>
          ) : null}
          {(
            activeTrip as unknown as {
              driver?: { name: string; latitude?: number | null; longitude?: number | null } | null;
            }
          ).driver ? (
            <DriverInfoCard
              name={(activeTrip as unknown as { driver: { name: string } }).driver.name}
              vehicleLabel={
                (
                  activeTrip as unknown as {
                    driver: { latitude?: number | null; longitude?: number | null };
                  }
                ).driver.latitude !== null &&
                (
                  activeTrip as unknown as {
                    driver: { latitude?: number | null; longitude?: number | null };
                  }
                ).driver.latitude !== undefined
                  ? `Live GPS: ${(activeTrip as unknown as { driver: { latitude: number } }).driver.latitude.toFixed(4)}, ${(activeTrip as unknown as { driver: { longitude: number } }).driver.longitude.toFixed(4)}`
                  : 'AllGo Ride Partner'
              }
            />
          ) : null}
          <SosButton
            onPress={() => {
              const targetTripId = (activeTrip as unknown as { tripId?: string | null }).tripId;
              if (!targetTripId) {
                showToast({
                  title: 'Trip not active yet',
                  description: 'SOS is available once a driver is assigned to your trip.',
                  tone: 'warning',
                });
                return;
              }
              Alert.alert(
                'Send Emergency SOS?',
                'This will immediately alert AllGo safety support with your location.',
                [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'Send SOS',
                    style: 'destructive',
                    onPress: () => {
                      void (async () => {
                        try {
                          await mobileCustomerApi.request(
                            `/rides/trips/${targetTripId}/safety-event`,
                            {
                              method: 'POST',
                              body: JSON.stringify({
                                eventType: 'sos',
                                latitude: pickupLat,
                                longitude: pickupLng,
                              }),
                            },
                          );
                          showToast({ title: 'Safety alert sent', tone: 'danger' });
                        } catch (err) {
                          showToast({
                            title: 'SOS failed',
                            description:
                              err instanceof Error ? err.message : 'Unable to send safety alert',
                            tone: 'danger',
                          });
                        }
                      })();
                    },
                  },
                ],
              );
            }}
          />
        </View>
      ) : null}

      <Text className="text-base font-bold text-foreground">Recent Rides</Text>
      {trips.length === 0 ? (
        <AppEmptyState
          title="No rides yet"
          description="Book a bike, auto, or car ride anytime—or right after a delivery."
        />
      ) : (
        trips.map((trip) => <TripStatusCard key={trip.id} trip={trip} />)
      )}
    </ScrollView>
  );
}
