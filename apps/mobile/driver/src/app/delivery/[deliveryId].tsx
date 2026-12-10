import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Platform, RefreshControl, ScrollView, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import {
  BrandHeader,
  BundleDeliveryCard,
  DeliveryActionBar,
  NavigateButton,
  ProofOfDeliveryForm,
  useLivePolling,
  useToast,
} from '@org/ui-mobile';
import { mobileDriverApi } from '../../lib/auth';

interface DeliveryJobDetail {
  id: string;
  status: string;
  pickupLatitude?: number | string | null;
  pickupLongitude?: number | string | null;
  dropoffLatitude?: number | string | null;
  dropoffLongitude?: number | string | null;
  dropoffAddress?: string | null;
}

interface DeliveryStopItem {
  id: string;
  stopSequence: number;
  storeName?: string | null;
  orderType?: string | null;
  status: 'pending' | 'arrived' | 'picked_up' | 'completed';
  latitude?: number | string | null;
  longitude?: number | string | null;
}

export default function DeliveryDetailScreen() {
  const { deliveryId } = useLocalSearchParams<{ deliveryId: string }>();
  const { showToast } = useToast();
  const [job, setJob] = useState<DeliveryJobDetail | null>(null);
  const [stops, setStops] = useState<DeliveryStopItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const loadDelivery = useCallback(async () => {
    if (!deliveryId) return;
    try {
      const [activeJobs, stopList] = await Promise.all([
        mobileDriverApi.request<DeliveryJobDetail[]>('/partners/deliveries/active').catch(() => []),
        mobileDriverApi
          .request<DeliveryStopItem[]>(`/partners/deliveries/${deliveryId}/stops`)
          .catch(() => []),
      ]);
      const found = activeJobs.find((j) => j.id === deliveryId) ?? null;
      setJob(found);
      setStops(stopList);
    } catch (err) {
      showToast({
        title: 'Unable to load delivery',
        description: err instanceof Error ? err.message : 'Please try again',
        tone: 'danger',
      });
    }
  }, [deliveryId, showToast]);

  useEffect(() => {
    setLoading(true);
    void loadDelivery().finally(() => setLoading(false));
  }, [loadDelivery]);

  useLivePolling(loadDelivery, 10_000, Boolean(deliveryId));

  const openMaps = (destination: { latitude: number; longitude: number }) => {
    const coords = `${destination.latitude},${destination.longitude}`;
    const url =
      Platform.OS === 'ios'
        ? `maps:0,0?q=Delivery@${coords}`
        : `geo:${coords}?q=${coords}(AllGo%20Delivery)`;
    void Linking.openURL(url).catch(() => {
      showToast({ title: 'Unable to open maps', tone: 'danger' });
    });
  };

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator size="large" />
      </View>
    );
  }

  const nextStop = stops.find((s) => s.status !== 'picked_up' && s.status !== 'completed');
  const pickedUp =
    job?.status === 'picked_up' ||
    job?.status === 'arrived_at_customer' ||
    (stops.length > 0 && !nextStop);

  const navLat = Number(
    nextStop?.latitude ?? (pickedUp ? job?.dropoffLatitude : job?.pickupLatitude) ?? 0,
  );
  const navLng = Number(
    nextStop?.longitude ?? (pickedUp ? job?.dropoffLongitude : job?.pickupLongitude) ?? 0,
  );
  const hasCoordinates = navLat !== 0 || navLng !== 0;

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerClassName="gap-5 p-4 pb-8"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={async () => {
            setRefreshing(true);
            await loadDelivery();
            setRefreshing(false);
          }}
        />
      }
    >
      <BrandHeader roleLabel="PARTNER" subtitle={`DELIVERY #${(deliveryId ?? '').slice(0, 8)}`} />

      <Text className="text-sm font-semibold text-muted">
        Status: {(job?.status ?? 'assigned').replace(/_/g, ' ').toUpperCase()}
      </Text>

      {stops.length > 0 ? (
        <BundleDeliveryCard
          title="Multi-Stop Bundle Pickups"
          summaryText={`${stops.filter((s) => s.status === 'picked_up' || s.status === 'completed').length}/${stops.length} Picked Up`}
          stops={stops.map((s) => ({
            id: s.id,
            stopSequence: s.stopSequence,
            storeName: s.storeName ?? `Stop #${s.stopSequence}`,
            orderType: s.orderType ?? 'delivery',
            status: s.status,
          }))}
          dropoffAddress={job?.dropoffAddress ?? 'Customer Dropoff'}
          primaryActionLabel={
            nextStop ? `Confirm Pickup: ${nextStop.storeName ?? `Stop #${nextStop.stopSequence}`}` : undefined
          }
          isSubmitting={submitting}
          onPrimaryAction={
            nextStop && deliveryId
              ? async () => {
                  setSubmitting(true);
                  try {
                    await mobileDriverApi.request(
                      `/partners/deliveries/${deliveryId}/stops/${nextStop.id}/complete`,
                      { method: 'POST' },
                    );
                    showToast({ title: 'Stop pickup confirmed', tone: 'success' });
                    await loadDelivery();
                  } catch (err) {
                    showToast({
                      title: 'Stop update failed',
                      description: err instanceof Error ? err.message : 'Unable to confirm stop',
                      tone: 'danger',
                    });
                  } finally {
                    setSubmitting(false);
                  }
                }
              : undefined
          }
        />
      ) : null}

      {hasCoordinates ? (
        <NavigateButton
          destination={{ latitude: navLat, longitude: navLng }}
          label={pickedUp ? 'Navigate to Dropoff' : 'Navigate to Pickup'}
          onPress={openMaps}
        />
      ) : null}

      {!pickedUp && stops.length === 0 ? (
        <View className="gap-3">
          {job?.status === 'accepted' ? (
            <View className="gap-3">
              <DeliveryActionBar
                primaryLabel="Arrived at Store"
                isSubmitting={submitting}
                onPrimary={async () => {
                  if (!deliveryId) return;
                  setSubmitting(true);
                  try {
                    await mobileDriverApi.request(
                      `/partners/deliveries/${deliveryId}/arrived-at-merchant`,
                      { method: 'POST' },
                    );
                    showToast({
                      title: 'Customer & merchant notified of arrival',
                      tone: 'success',
                    });
                    await loadDelivery();
                  } catch (err) {
                    showToast({
                      title: 'Update failed',
                      description: err instanceof Error ? err.message : 'Unable to update status',
                      tone: 'danger',
                    });
                  } finally {
                    setSubmitting(false);
                  }
                }}
              />
              <DeliveryActionBar
                primaryLabel="Confirm Pickup"
                isSubmitting={submitting}
                onPrimary={async () => {
                  if (!deliveryId) return;
                  setSubmitting(true);
                  try {
                    await mobileDriverApi.request(`/partners/deliveries/${deliveryId}/pickup`, {
                      method: 'POST',
                    });
                    showToast({ title: 'Pickup confirmed', tone: 'success' });
                    await loadDelivery();
                  } catch (err) {
                    showToast({
                      title: 'Pickup failed',
                      description: err instanceof Error ? err.message : 'Unable to confirm pickup',
                      tone: 'danger',
                    });
                  } finally {
                    setSubmitting(false);
                  }
                }}
              />
            </View>
          ) : (
            <DeliveryActionBar
              primaryLabel="Confirm Pickup"
              isSubmitting={submitting}
              onPrimary={async () => {
                if (!deliveryId) return;
                setSubmitting(true);
                try {
                  await mobileDriverApi.request(`/partners/deliveries/${deliveryId}/pickup`, {
                    method: 'POST',
                  });
                  showToast({ title: 'Pickup confirmed', tone: 'success' });
                  await loadDelivery();
                } catch (err) {
                  showToast({
                    title: 'Pickup failed',
                    description: err instanceof Error ? err.message : 'Unable to confirm pickup',
                    tone: 'danger',
                  });
                } finally {
                  setSubmitting(false);
                }
              }}
            />
          )}
        </View>
      ) : pickedUp ? (
        <View className="gap-3">
          {job?.status === 'picked_up' ? (
            <DeliveryActionBar
              primaryLabel="Arrived at Customer"
              isSubmitting={submitting}
              onPrimary={async () => {
                if (!deliveryId) return;
                setSubmitting(true);
                try {
                  await mobileDriverApi.request(
                    `/partners/deliveries/${deliveryId}/arrived-at-customer`,
                    { method: 'POST' },
                  );
                  showToast({ title: 'Customer notified of arrival', tone: 'success' });
                  await loadDelivery();
                } catch (err) {
                  showToast({
                    title: 'Update failed',
                    description: err instanceof Error ? err.message : 'Unable to update status',
                    tone: 'danger',
                  });
                } finally {
                  setSubmitting(false);
                }
              }}
            />
          ) : null}
        <ProofOfDeliveryForm
          isSubmitting={submitting}
          onSubmit={async (values) => {
            if (!deliveryId) return;
            setSubmitting(true);
            try {
              await mobileDriverApi.request(`/partners/deliveries/${deliveryId}/complete`, {
                method: 'POST',
                body: JSON.stringify(values),
              });
              showToast({
                title: 'Delivery completed',
                description: '3-minute ride handoff window is now active for this customer.',
                tone: 'success',
              });
              router.replace('/rides');
            } catch (err) {
              showToast({
                title: 'Completion failed',
                description: err instanceof Error ? err.message : 'Unable to complete delivery',
                tone: 'danger',
              });
            } finally {
              setSubmitting(false);
            }
          }}
        />
        </View>
      ) : null}
    </ScrollView>
  );
}
