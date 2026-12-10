import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Platform, RefreshControl, ScrollView, View } from 'react-native';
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

interface DeliveryStop {
  id: string;
  stopSequence: number;
  storeName?: string | null;
  orderType?: string | null;
  status: 'pending' | 'arrived' | 'picked_up' | 'completed';
  latitude?: number | string | null;
  longitude?: number | string | null;
}

export default function DriverMapScreen() {
  const { showToast } = useToast();
  const [activeJob, setActiveJob] = useState<ActiveDeliveryJob | null>(null);
  const [stops, setStops] = useState<DeliveryStop[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadActiveRoute = useCallback(async () => {
    try {
      const activeJobs = await mobileDriverApi.request<ActiveDeliveryJob[]>(
        '/partners/deliveries/active',
      );
      const job = activeJobs[0] ?? null;
      setActiveJob(job);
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
        description: err instanceof Error ? err.message : 'Unable to load active delivery route',
        tone: 'danger',
      });
    }
  }, [showToast]);

  useEffect(() => {
    setLoading(true);
    void loadActiveRoute().finally(() => setLoading(false));
  }, [loadActiveRoute]);

  useLivePolling(loadActiveRoute, 10_000, Boolean(activeJob));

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

  if (!activeJob) {
    return (
      <View className="flex-1 justify-center bg-background p-4">
        <AppEmptyState
          title="No active delivery route"
          description="Accept an available delivery job from Home or Deliveries to start live turn-by-turn navigation."
          action={
            <Button className="rounded-full" onPress={() => router.push('/(tabs)/deliveries')}>
              <Button.Label>Browse Available Jobs</Button.Label>
            </Button>
          }
        />
      </View>
    );
  }

  const nextStop = stops.find((s) => s.status !== 'picked_up' && s.status !== 'completed');
  const isPickedUp = activeJob.status === 'picked_up' || activeJob.status === 'en_route_to_dropoff';
  const targetLat = Number(
    nextStop?.latitude ?? (isPickedUp ? activeJob.dropoffLatitude : activeJob.pickupLatitude) ?? 0,
  );
  const targetLng = Number(
    nextStop?.longitude ??
      (isPickedUp ? activeJob.dropoffLongitude : activeJob.pickupLongitude) ??
      0,
  );
  const hasCoords = targetLat !== 0 || targetLng !== 0;
  const destinationLabel = nextStop?.storeName
    ? `Stop ${nextStop.stopSequence}: ${nextStop.storeName}`
    : isPickedUp
      ? 'Customer Dropoff'
      : 'Merchant Pickup';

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
      <BrandHeader roleLabel="PARTNER" subtitle="LIVE NAVIGATION" />

      {hasCoords ? (
        <MapPreview
          point={{ latitude: targetLat, longitude: targetLng }}
          label={destinationLabel}
        />
      ) : null}

      {stops.length > 0 ? (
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
            (isPickedUp ? activeJob.dropoffAddress : activeJob.pickupAddress) ??
            `Job #${activeJob.id.slice(0, 8)}`
          }
          city={`Status: ${activeJob.status.replace(/_/g, ' ')}`}
        />
      )}

      {hasCoords ? (
        <NavigateButton
          destination={{ latitude: targetLat, longitude: targetLng }}
          label={`Navigate to ${destinationLabel}`}
          onPress={(destination) => openExternalMaps(destination, destinationLabel)}
        />
      ) : null}
    </ScrollView>
  );
}
