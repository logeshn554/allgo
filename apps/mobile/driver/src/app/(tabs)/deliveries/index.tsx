import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { AppEmptyState, DeliveryJobCard, useToast } from '@org/ui-mobile';
import { mobileDriverApi } from '../../../lib/auth';

interface DeliveryJobItem {
  id: string;
  status: string;
  pickupAddress?: string;
  dropoffAddress?: string;
  payoutPaise?: number;
}

export default function DriverDeliveriesScreen() {
  const { showToast } = useToast();
  const [jobs, setJobs] = useState<DeliveryJobItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadDeliveries = useCallback(async () => {
    try {
      const list = await mobileDriverApi.request<DeliveryJobItem[]>(
        '/partners/deliveries/available',
      );
      setJobs(list);
    } catch (err) {
      showToast({
        title: 'Failed to load deliveries',
        description: err instanceof Error ? err.message : 'Unable to fetch deliveries',
        tone: 'danger',
      });
    }
  }, [showToast]);

  useEffect(() => {
    setLoading(true);
    void loadDeliveries().finally(() => setLoading(false));
  }, [loadDeliveries]);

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
      contentContainerClassName="gap-4 p-4 pb-8"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={async () => {
            setRefreshing(true);
            await loadDeliveries();
            setRefreshing(false);
          }}
        />
      }
    >
      <Text className="text-lg font-semibold text-foreground">Deliveries</Text>
      {jobs.length === 0 ? (
        <AppEmptyState
          title="No deliveries available"
          description="Pull down to refresh for new delivery jobs."
        />
      ) : (
        jobs.map((job) => (
          <DeliveryJobCard
            key={job.id}
            job={{
              id: job.id,
              status: job.status as never,
              pickupAddress: job.pickupAddress ?? 'Pickup',
              dropoffAddress: job.dropoffAddress ?? 'Dropoff',
              payoutPaise: job.payoutPaise ?? 0,
            } as never}
            onPress={() => router.push(`/delivery/${job.id}`)}
          />
        ))
      )}
    </ScrollView>
  );
}
