import { useCallback, useEffect, useState } from 'react';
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

export default function CustomerRidesScreen() {
  const { deliveryJobId } = useLocalSearchParams<{ deliveryJobId?: string }>();
  const { showToast } = useToast();
  const { identity } = useSession();

  const [categories, setCategories] = useState<RideCategory[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [trips, setTrips] = useState<RideTripSummary[]>([]);
  const [dropoffAddress, setDropoffAddress] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const pickupLat = identity?.customerProfile?.defaultLatitude ?? 11.0168;
  const pickupLng = identity?.customerProfile?.defaultLongitude ?? 76.9558;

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
      const idempotencyKey = `ride-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      if (deliveryJobId) {
        await mobileCustomerApi.request('/rides/handoff', {
          method: 'POST',
          body: JSON.stringify({
            deliveryJobId,
            categoryId: selectedCategoryId,
            dropoffAddress: dropoffAddress.trim(),
            dropoffLatitude: pickupLat + 0.025,
            dropoffLongitude: pickupLng + 0.02,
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
            pickupAddress: 'Current Location',
            pickupLatitude: pickupLat,
            pickupLongitude: pickupLng,
            dropoffAddress: dropoffAddress.trim(),
            dropoffLatitude: pickupLat + 0.025,
            dropoffLongitude: pickupLng + 0.02,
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
            value={dropoffAddress}
            onChangeText={setDropoffAddress}
            placeholder="Enter dropoff destination (e.g. Gandhipuram)"
          />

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
          {(activeTrip as unknown as { driver?: { name: string; latitude?: number | null; longitude?: number | null } | null }).driver ? (
            <DriverInfoCard
              name={(activeTrip as unknown as { driver: { name: string } }).driver.name}
              vehicleLabel={
                (activeTrip as unknown as { driver: { latitude?: number | null; longitude?: number | null } }).driver.latitude != null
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
                          await mobileCustomerApi.request(`/rides/trips/${targetTripId}/safety-event`, {
                            method: 'POST',
                            body: JSON.stringify({
                              eventType: 'sos',
                              latitude: pickupLat,
                              longitude: pickupLng,
                            }),
                          });
                          showToast({ title: 'Safety alert sent', tone: 'danger' });
                        } catch (err) {
                          showToast({
                            title: 'SOS failed',
                            description: err instanceof Error ? err.message : 'Unable to send safety alert',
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
