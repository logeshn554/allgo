import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, Text, View } from 'react-native';
import { Button, Card, Input } from 'heroui-native';
import {
  AppEmptyState,
  BrandHeader,
  RideHandoffBanner,
  useLivePolling,
  useToast,
} from '@org/ui-mobile';
import { mobileDriverApi } from '../../lib/auth';

interface AvailableRideRequest {
  id: string;
  tripId?: string | null;
  status: string;
  pickupAddress?: string;
  dropoffAddress?: string;
  estimatedFare?: string | number;
  handoffExpiresAt?: string | null;
}

export default function DriverRidesScreen() {
  const { showToast } = useToast();
  const [requests, setRequests] = useState<AvailableRideRequest[]>([]);
  const [activeTripId, setActiveTripId] = useState<string | null>(null);
  const [tripStarted, setTripStarted] = useState(false);
  const [startPin, setStartPin] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadRides = useCallback(async () => {
    try {
      const list = await mobileDriverApi.request<AvailableRideRequest[]>('/rides/available');
      setRequests(list);
    } catch (err) {
      showToast({
        title: 'Unable to load ride requests',
        description: err instanceof Error ? err.message : 'Please try again',
        tone: 'danger',
      });
    }
  }, [showToast]);

  useEffect(() => {
    setLoading(true);
    void loadRides().finally(() => setLoading(false));
  }, [loadRides]);

  useLivePolling(loadRides, 8_000, true);

  const respondHandoff = async (requestId: string, accept: boolean) => {
    setBusyId(requestId);
    try {
      const res = await mobileDriverApi.request<{ trip?: { id: string } }>(
        `/rides/${requestId}/handoff-respond`,
        {
          method: 'POST',
          body: JSON.stringify({ accept }),
        },
      );
      if (accept && res?.trip?.id) {
        setActiveTripId(res.trip.id);
        setTripStarted(false);
      }
      showToast({
        title: accept ? 'Handoff ride accepted' : 'Handoff declined',
        description: accept
          ? 'Enter the customer 4-digit PIN below to start the ride.'
          : 'Ride returned to the nearby partner pool.',
        tone: accept ? 'success' : 'info',
      });
      await loadRides();
    } catch (err) {
      showToast({
        title: 'Response failed',
        description: err instanceof Error ? err.message : 'Unable to respond to ride offer',
        tone: 'danger',
      });
    } finally {
      setBusyId(null);
    }
  };

  const acceptStandardRide = async (requestId: string) => {
    setBusyId(requestId);
    try {
      const res = await mobileDriverApi.request<{ trip?: { id: string } }>(
        `/rides/${requestId}/accept`,
        { method: 'POST' },
      );
      if (res?.trip?.id) {
        setActiveTripId(res.trip.id);
        setTripStarted(false);
      }
      showToast({ title: 'Ride accepted', tone: 'success' });
      await loadRides();
    } catch (err) {
      showToast({
        title: 'Accept failed',
        description: err instanceof Error ? err.message : 'Unable to accept ride',
        tone: 'danger',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleStartTrip = async () => {
    if (!activeTripId || startPin.trim().length !== 4) {
      showToast({
        title: '4-digit PIN required',
        description: 'Ask the passenger for their 4-digit ride start PIN.',
        tone: 'warning',
      });
      return;
    }
    setBusyId(activeTripId);
    try {
      await mobileDriverApi.request(`/rides/trips/${activeTripId}/start`, {
        method: 'POST',
        body: JSON.stringify({ startPin: startPin.trim() }),
      });
      setTripStarted(true);
      setStartPin('');
      showToast({ title: 'Ride started', tone: 'success' });
    } catch (err) {
      showToast({
        title: 'Could not start ride',
        description: err instanceof Error ? err.message : 'Invalid PIN or trip state',
        tone: 'danger',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleCompleteTrip = async () => {
    if (!activeTripId) return;
    setBusyId(activeTripId);
    try {
      await mobileDriverApi.request(`/rides/trips/${activeTripId}/complete`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      showToast({ title: 'Ride completed', tone: 'success' });
      setActiveTripId(null);
      setTripStarted(false);
      await loadRides();
    } catch (err) {
      showToast({
        title: 'Could not complete ride',
        description: err instanceof Error ? err.message : 'Unable to complete trip',
        tone: 'danger',
      });
    } finally {
      setBusyId(null);
    }
  };

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator size="large" />
      </View>
    );
  }

  const handoffOffers = requests.filter(
    (r) => r.status === 'handoff_offered' && Boolean(r.handoffExpiresAt),
  );
  const standardRides = requests.filter((r) => r.status !== 'handoff_offered');

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerClassName="gap-4 p-4 pb-10"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={async () => {
            setRefreshing(true);
            await loadRides();
            setRefreshing(false);
          }}
        />
      }
    >
      <BrandHeader roleLabel="PARTNER" subtitle="RIDES & 3-MIN HANDOFF OFFERS" />

      {activeTripId ? (
        <Card className="rounded-3xl border-2 border-accent bg-surface p-4">
          <View className="gap-3">
            <Text className="text-base font-bold text-foreground">
              {tripStarted ? 'Trip In Progress' : 'Verify Passenger PIN to Start'}
            </Text>
            {!tripStarted ? (
              <>
                <Button
                  variant="secondary"
                  className="rounded-full"
                  isDisabled={busyId === activeTripId}
                  onPress={() => {
                    void (async () => {
                      if (!activeTripId) return;
                      setBusyId(activeTripId);
                      try {
                        await mobileDriverApi.request(`/rides/trips/${activeTripId}/arrived`, {
                          method: 'POST',
                        });
                        showToast({ title: 'Customer notified you have arrived', tone: 'success' });
                      } catch (err) {
                        showToast({
                          title: 'Could not notify arrival',
                          description: err instanceof Error ? err.message : 'Unable to update',
                          tone: 'danger',
                        });
                      } finally {
                        setBusyId(null);
                      }
                    })();
                  }}
                >
                  <Button.Label>Arrived at Pickup</Button.Label>
                </Button>
                <Input
                  value={startPin}
                  onChangeText={setStartPin}
                  keyboardType="numeric"
                  maxLength={4}
                  placeholder="Enter 4-digit start PIN"
                />
                <Button
                  className="rounded-full"
                  isDisabled={busyId === activeTripId}
                  onPress={() => void handleStartTrip()}
                >
                  <Button.Label>Start Ride</Button.Label>
                </Button>
              </>
            ) : (
              <Button
                className="rounded-full"
                isDisabled={busyId === activeTripId}
                onPress={() => void handleCompleteTrip()}
              >
                <Button.Label>Complete Ride</Button.Label>
              </Button>
            )}
          </View>
        </Card>
      ) : null}

      {handoffOffers.map((offer) => (
        <RideHandoffBanner
          key={offer.id}
          mode="driver"
          expiresAt={offer.handoffExpiresAt as string}
          dropoffLabel={offer.dropoffAddress}
          estimatedFare={offer.estimatedFare}
          isSubmitting={busyId === offer.id}
          onPrimaryAction={() => void respondHandoff(offer.id, true)}
          onDecline={() => void respondHandoff(offer.id, false)}
        />
      ))}

      <Text className="text-base font-bold text-foreground">Available Ride Requests</Text>
      {standardRides.length === 0 ? (
        <AppEmptyState
          title="No nearby ride requests"
          description="Pull down to refresh or complete a delivery to unlock 3-minute ride handoffs."
        />
      ) : (
        standardRides.map((req) => (
          <Card key={req.id} className="rounded-3xl border border-border bg-surface p-4">
            <View className="gap-2">
              <Text className="text-sm font-bold text-foreground">
                Pickup: {req.pickupAddress ?? 'Nearby'}
              </Text>
              <Text className="text-xs text-muted">
                Dropoff: {req.dropoffAddress ?? 'Destination'}
                {req.estimatedFare != null ? ` • Est. ₹${req.estimatedFare}` : ''}
              </Text>
              <Button
                className="mt-1 rounded-full"
                isDisabled={busyId === req.id}
                onPress={() => void acceptStandardRide(req.id)}
              >
                <Button.Label>{busyId === req.id ? 'Accepting...' : 'Accept Ride'}</Button.Label>
              </Button>
            </View>
          </Card>
        ))
      )}
    </ScrollView>
  );
}
