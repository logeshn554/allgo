import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Platform,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { Button, Card, Input } from 'heroui-native';
import {
  AppEmptyState,
  BrandHeader,
  NavigateButton,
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

interface ActivePartnerTrip {
  id: string;
  rideRequestId: string;
  status: string;
  pickupAddress: string;
  dropoffAddress: string;
  pickupLatitude?: number | null;
  pickupLongitude?: number | null;
  dropoffLatitude?: number | null;
  dropoffLongitude?: number | null;
  estimatedFare?: string;
  paymentMethod?: string;
  passenger?: { name: string; phone: string | null } | null;
}

export default function DriverRidesScreen() {
  const { showToast } = useToast();
  const [requests, setRequests] = useState<AvailableRideRequest[]>([]);
  const [handoffOffers, setHandoffOffers] = useState<AvailableRideRequest[]>([]);
  const [activeTrip, setActiveTrip] = useState<ActivePartnerTrip | null>(null);
  const [startPin, setStartPin] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadRides = useCallback(async () => {
    try {
      const [partnerState, availableList] = await Promise.all([
        mobileDriverApi
          .request<{
            activeTrip: ActivePartnerTrip | null;
            handoffOffers: AvailableRideRequest[];
          }>('/rides/partner/active')
          .catch(() => ({ activeTrip: null, handoffOffers: [] })),
        mobileDriverApi.request<AvailableRideRequest[]>('/rides/available').catch(() => []),
      ]);
      setActiveTrip(partnerState?.activeTrip ?? null);
      setHandoffOffers(partnerState?.handoffOffers ?? []);
      setRequests(availableList);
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

  const openMaps = (destination: { latitude: number; longitude: number }, label: string) => {
    const coords = `${destination.latitude},${destination.longitude}`;
    const encoded = encodeURIComponent(label);
    const url =
      Platform.OS === 'ios'
        ? `maps:0,0?q=${encoded}@${coords}`
        : `geo:${coords}?q=${coords}(${encoded})`;
    void Linking.openURL(url).catch(() => {
      showToast({ title: 'Unable to open maps', tone: 'danger' });
    });
  };

  const respondHandoff = async (requestId: string, accept: boolean) => {
    setBusyId(requestId);
    try {
      await mobileDriverApi.request(`/rides/${requestId}/handoff-respond`, {
        method: 'POST',
        body: JSON.stringify({ accept }),
      });
      showToast({
        title: accept ? 'Handoff ride accepted' : 'Handoff declined',
        description: accept
          ? 'Enter the passenger 4-digit PIN below to start the ride.'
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
      await mobileDriverApi.request(`/rides/${requestId}/accept`, { method: 'POST' });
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

  const handleArrived = async () => {
    if (!activeTrip) return;
    setBusyId(activeTrip.id);
    try {
      await mobileDriverApi.request(`/rides/trips/${activeTrip.id}/arrived`, { method: 'POST' });
      showToast({ title: 'Passenger notified of arrival', tone: 'success' });
      await loadRides();
    } catch (err) {
      showToast({
        title: 'Could not notify arrival',
        description: err instanceof Error ? err.message : 'Unable to update',
        tone: 'danger',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleStartTrip = async () => {
    if (!activeTrip || startPin.trim().length !== 4) {
      showToast({
        title: '4-digit PIN required',
        description: 'Ask the passenger for their 4-digit ride start PIN.',
        tone: 'warning',
      });
      return;
    }
    setBusyId(activeTrip.id);
    try {
      await mobileDriverApi.request(`/rides/trips/${activeTrip.id}/start`, {
        method: 'POST',
        body: JSON.stringify({ startPin: startPin.trim() }),
      });
      setStartPin('');
      showToast({ title: 'Ride started', tone: 'success' });
      await loadRides();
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
    if (!activeTrip) return;
    setBusyId(activeTrip.id);
    try {
      await mobileDriverApi.request(`/rides/trips/${activeTrip.id}/complete`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      showToast({ title: 'Ride completed', tone: 'success' });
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

  const handleCancelTrip = async () => {
    if (!activeTrip) return;
    setBusyId(activeTrip.id);
    try {
      await mobileDriverApi.request(`/rides/trips/${activeTrip.id}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Cancelled by driver' }),
      });
      showToast({ title: 'Ride cancelled', tone: 'info' });
      await loadRides();
    } catch (err) {
      showToast({
        title: 'Cancel failed',
        description: err instanceof Error ? err.message : 'Unable to cancel ride',
        tone: 'danger',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleSos = async () => {
    if (!activeTrip) return;
    setBusyId(activeTrip.id);
    try {
      await mobileDriverApi.request(`/rides/trips/${activeTrip.id}/safety-event`, {
        method: 'POST',
        body: JSON.stringify({
          eventType: 'sos',
          notes: 'Driver triggered emergency SOS alert',
        }),
      });
      showToast({
        title: 'SOS Alert Sent',
        description: 'AllGo Safety Team has been notified.',
        tone: 'danger',
      });
    } catch (err) {
      showToast({
        title: 'SOS failed',
        description: err instanceof Error ? err.message : 'Please call emergency services directly',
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

  const tripStarted = activeTrip?.status === 'in_progress';
  const navLat = tripStarted ? activeTrip?.dropoffLatitude : activeTrip?.pickupLatitude;
  const navLng = tripStarted ? activeTrip?.dropoffLongitude : activeTrip?.pickupLongitude;
  const hasNavCoords = Boolean(navLat && navLng);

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

      {activeTrip ? (
        <Card className="rounded-3xl border-2 border-accent bg-surface p-4">
          <View className="gap-3">
            <Text className="text-base font-bold text-foreground">
              {tripStarted
                ? 'Trip In Progress'
                : activeTrip.status === 'partner_arrived'
                  ? 'Arrived — Verify Passenger PIN'
                  : 'Heading to Pickup'}
            </Text>
            <Text className="text-xs text-muted">
              Pickup: {activeTrip.pickupAddress}
            </Text>
            <Text className="text-xs text-muted">
              Dropoff: {activeTrip.dropoffAddress}
              {activeTrip.estimatedFare ? ` • Est. ₹${activeTrip.estimatedFare}` : ''}
            </Text>
            {activeTrip.passenger ? (
              <View className="flex-row items-center justify-between">
                <Text className="text-xs font-medium text-foreground">
                  Passenger: {activeTrip.passenger.name}
                </Text>
                {activeTrip.passenger.phone ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    className="rounded-full"
                    onPress={() => void Linking.openURL(`tel:${activeTrip.passenger!.phone}`)}
                  >
                    <Button.Label>Call</Button.Label>
                  </Button>
                ) : null}
              </View>
            ) : null}

            {hasNavCoords ? (
              <NavigateButton
                destination={{ latitude: Number(navLat), longitude: Number(navLng) }}
                label={tripStarted ? 'Navigate to Dropoff' : 'Navigate to Pickup'}
                onPress={(dest) => openMaps(dest, tripStarted ? 'Ride Dropoff' : 'Ride Pickup')}
              />
            ) : null}

            {!tripStarted ? (
              <>
                {activeTrip.status !== 'partner_arrived' ? (
                  <Button
                    variant="secondary"
                    className="rounded-full"
                    isDisabled={busyId === activeTrip.id}
                    onPress={() => void handleArrived()}
                  >
                    <Button.Label>Arrived at Pickup</Button.Label>
                  </Button>
                ) : null}
                <Input
                  value={startPin}
                  onChangeText={setStartPin}
                  keyboardType="numeric"
                  maxLength={4}
                  placeholder="Enter 4-digit start PIN"
                />
                <Button
                  className="rounded-full"
                  isDisabled={busyId === activeTrip.id}
                  onPress={() => void handleStartTrip()}
                >
                  <Button.Label>Start Ride</Button.Label>
                </Button>
                <Button
                  variant="danger-soft"
                  className="rounded-full"
                  isDisabled={busyId === activeTrip.id}
                  onPress={() => void handleCancelTrip()}
                >
                  <Button.Label>Cancel Ride</Button.Label>
                </Button>
              </>
            ) : (
              <>
                <Button
                  className="rounded-full"
                  isDisabled={busyId === activeTrip.id}
                  onPress={() => void handleCompleteTrip()}
                >
                  <Button.Label>Complete Ride</Button.Label>
                </Button>
                <Button
                  variant="danger-soft"
                  className="rounded-full"
                  isDisabled={busyId === activeTrip.id}
                  onPress={() => void handleSos()}
                >
                  <Button.Label>Emergency SOS</Button.Label>
                </Button>
              </>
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
      {requests.length === 0 ? (
        <AppEmptyState
          title="No nearby ride requests"
          description="Pull down to refresh or complete a delivery to unlock 3-minute ride handoffs."
        />
      ) : (
        requests.map((req) => (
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
                isDisabled={busyId === req.id || Boolean(activeTrip)}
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
