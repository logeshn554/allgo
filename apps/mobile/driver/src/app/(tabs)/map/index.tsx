import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { Button } from 'heroui-native';
import {
  AddressSummary,
  AppEmptyState,
  BrandHeader,
  BundleDeliveryCard,
  MapPreview,
  NavigateButton,
  useLivePolling,
  useToast,
} from '@org/ui-mobile';
import { mobileDriverApi } from '../../../lib/auth';

interface ActiveDeliveryJob {
  id: string;
  status: string;
  pickupLatitude?: number | string | null;
  pickupLongitude?: number | string | null;
  dropoffLatitude?: number | string | null;
  dropoffLongitude?: number | string | null;
  pickupAddress?: string | null;
  dropoffAddress?: string | null;
}

interface ActiveRideTrip {
  id: string;
  rideRequestId?: string;
  status: string;
  pickupAddress?: string | null;
  dropoffAddress?: string | null;
  pickupLatitude?: number | string | null;
  pickupLongitude?: number | string | null;
  dropoffLatitude?: number | string | null;
  dropoffLongitude?: number | string | null;
}

interface DeliveryStop {
  id: string;
  stopSequence: number;
  storeName?: string | null;
  orderType?: string | null;
  status: 'pending' | 'arrived' | 'picked_up' | 'completed';
  latitude?: number | string | null;
  longitude?: number | string | null;
}

function toPoint(lat?: number | string | null, lng?: number | string | null) {
  const la = Number(lat);
  const lo = Number(lng);
  if (!Number.isFinite(la) || !Number.isFinite(lo) || (la === 0 && lo === 0)) {
    return null;
  }
  return { latitude: la, longitude: lo };
}

export default function DriverMapScreen() {
  const { showToast } = useToast();
  const [activeJob, setActiveJob] = useState<ActiveDeliveryJob | null>(null);
  const [activeRide, setActiveRide] = useState<ActiveRideTrip | null>(null);
  const [mode, setMode] = useState<'delivery' | 'ride'>('delivery');
  const [stops, setStops] = useState<DeliveryStop[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadActiveRoute = useCallback(async () => {
    try {
      const [jobsRes, rideRes] = await Promise.allSettled([
        mobileDriverApi.request<ActiveDeliveryJob[]>('/partners/deliveries/active'),
        mobileDriverApi.request<{ activeTrip: ActiveRideTrip | null }>('/rides/partner/active'),
      ]);

      const job = jobsRes.status === 'fulfilled' ? (jobsRes.value[0] ?? null) : null;
      const ride = rideRes.status === 'fulfilled' ? (rideRes.value?.activeTrip ?? null) : null;

      setActiveJob(job);
      setActiveRide(ride);

      if (!job && ride) {
        setMode('ride');
      } else if (job && !ride) {
        setMode('delivery');
      }

      if (job) {
        const jobStops = await mobileDriverApi
          .request<DeliveryStop[]>(`/partners/deliveries/${job.id}/stops`)
          .catch(() => []);
        setStops(jobStops);
      } else {
        setStops([]);
      }
    } catch (err) {
      showToast({
        title: 'Route sync failed',
        description: err instanceof Error ? err.message : 'Unable to load active route',
        tone: 'danger',
      });
    }
  }, [showToast]);

  useEffect(() => {
    setLoading(true);
    void loadActiveRoute().finally(() => setLoading(false));
  }, [loadActiveRoute]);

  useLivePolling(loadActiveRoute, 10_000, Boolean(activeJob || activeRide));

  const openExternalMaps = (destination: { latitude: number; longitude: number }, label: string) => {
    const coords = `${destination.latitude},${destination.longitude}`;
    const encodedLabel = encodeURIComponent(label);
    const url =
      Platform.OS === 'ios'
        ? `maps:0,0?q=${encodedLabel}@${coords}`
        : `geo:${coords}?q=${coords}(${encodedLabel})`;
    void Linking.openURL(url).catch(() => {
      showToast({ title: 'Unable to open maps app', tone: 'danger' });
    });
  };

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator size="large" />
      </View>
    );
  }

  if (!activeJob && !activeRide) {
    return (
      <View className="flex-1 justify-center bg-background p-4">
        <AppEmptyState
          title="No active route"
          description="Accept an available delivery job or passenger ride to start live turn-by-turn navigation."
          action={
            <View className="flex-row gap-2">
              <Button className="rounded-full" onPress={() => router.push('/(tabs)/deliveries')}>
                <Button.Label>Deliveries</Button.Label>
              </Button>
              <Button
                variant="secondary"
                className="rounded-full"
                onPress={() => router.push('/(tabs)/rides')}
              >
                <Button.Label>Passenger Rides</Button.Label>
              </Button>
            </View>
          }
        />
      </View>
    );
  }

  const showingRide = mode === 'ride' && Boolean(activeRide);

  const pickupPoint = showingRide
    ? toPoint(activeRide?.pickupLatitude, activeRide?.pickupLongitude)
    : toPoint(activeJob?.pickupLatitude, activeJob?.pickupLongitude);
  const dropoffPoint = showingRide
    ? toPoint(activeRide?.dropoffLatitude, activeRide?.dropoffLongitude)
    : toPoint(activeJob?.dropoffLatitude, activeJob?.dropoffLongitude);

  const nextStop = !showingRide
    ? stops.find((s) => s.status !== 'picked_up' && s.status !== 'completed')
    : undefined;
  const nextStopPoint = toPoint(nextStop?.latitude, nextStop?.longitude);

  const isEnRouteToDropoff = showingRide
    ? activeRide?.status === 'in_progress'
    : activeJob?.status === 'picked_up' || activeJob?.status === 'arrived_at_customer';

  const primaryPoint = isEnRouteToDropoff
    ? (dropoffPoint ?? pickupPoint)
    : (nextStopPoint ?? pickupPoint ?? dropoffPoint);
  const secondaryPoint =
    primaryPoint && dropoffPoint && primaryPoint !== dropoffPoint ? dropoffPoint : null;

  const destinationLabel = showingRide
    ? isEnRouteToDropoff
      ? 'Passenger Dropoff'
      : 'Passenger Pickup'
    : nextStop?.storeName
      ? `Stop ${nextStop.stopSequence}: ${nextStop.storeName}`
      : isEnRouteToDropoff
        ? 'Customer Dropoff'
        : 'Merchant Pickup';

  const activeStatus = (showingRide ? activeRide?.status : activeJob?.status) ?? 'active';

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerClassName="gap-4 p-4 pb-8"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={async () => {
            setRefreshing(true);
            await loadActiveRoute();
            setRefreshing(false);
          }}
        />
      }
    >
      <BrandHeader
        roleLabel="PARTNER"
        subtitle={showingRide ? 'LIVE RIDE NAVIGATION' : 'LIVE DELIVERY NAVIGATION'}
      />

      {activeJob && activeRide ? (
        <View className="flex-row gap-2 rounded-2xl bg-surface p-1.5">
          <Pressable
            onPress={() => setMode('delivery')}
            className={`flex-1 items-center rounded-xl py-2 ${
              !showingRide ? 'bg-accent' : 'bg-transparent'
            }`}
          >
            <Text
              className={`text-xs font-semibold ${
                !showingRide ? 'text-accent-foreground' : 'text-muted'
              }`}
            >
              Active Delivery
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setMode('ride')}
            className={`flex-1 items-center rounded-xl py-2 ${
              showingRide ? 'bg-accent' : 'bg-transparent'
            }`}
          >
            <Text
              className={`text-xs font-semibold ${
                showingRide ? 'text-accent-foreground' : 'text-muted'
              }`}
            >
              Active Ride
            </Text>
          </Pressable>
        </View>
      ) : null}

      <MapPreview
        point={primaryPoint}
        label={destinationLabel}
        secondaryPoint={secondaryPoint}
        secondaryLabel={showingRide ? 'Passenger Dropoff' : 'Customer Dropoff'}
        statusLabel={activeStatus.replace(/_/g, ' ')}
        height={248}
        onOpenExternalMaps={(pt, lbl) => openExternalMaps(pt, lbl)}
      />

      {!showingRide && activeJob && stops.length > 0 ? (
        <BundleDeliveryCard
          title="Active Multi-Stop Route"
          summaryText={`${stops.length} Pickup Stops`}
          stops={stops.map((s) => ({
            id: s.id,
            stopSequence: s.stopSequence,
            storeName: s.storeName ?? `Stop #${s.stopSequence}`,
            orderType: s.orderType ?? 'delivery',
            status: s.status,
          }))}
          dropoffAddress={activeJob.dropoffAddress ?? 'Customer Dropoff'}
          primaryActionLabel="Open Active Delivery"
          onPrimaryAction={() => router.push(`/delivery/${activeJob.id}`)}
        />
      ) : (
        <AddressSummary
          label={destinationLabel}
          addressLine1={
            (showingRide
              ? isEnRouteToDropoff
                ? activeRide?.dropoffAddress
                : activeRide?.pickupAddress
              : isEnRouteToDropoff
                ? activeJob?.dropoffAddress
                : activeJob?.pickupAddress) ??
            `${showingRide ? 'Trip' : 'Job'} #${(showingRide ? activeRide?.id : activeJob?.id)?.slice(0, 8)}`
          }
          city={`Status: ${activeStatus.replace(/_/g, ' ')}`}
        />
      )}

      {primaryPoint ? (
        <NavigateButton
          destination={primaryPoint}
          label={`Navigate to ${destinationLabel}`}
          onPress={(destination) => openExternalMaps(destination, destinationLabel)}
        />
      ) : null}
    </ScrollView>
  );
}
