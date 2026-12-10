import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import type { DeliveryJobSummary } from '@org/types';
import { AppEmptyState, DeliveryJobCard, useToast } from '@org/ui-mobile';
import { mobileDriverApi } from '../../../lib/auth';

export default function DriverDeliveriesScreen() {
  const { showToast } = useToast();
  const [jobs, setJobs] = useState<DeliveryJobSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadDeliveries = useCallback(async () => {
    try {
      const list = await mobileDriverApi.request<DeliveryJobSummary[]>(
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
            job={job}
            onAccept={async (jobId) => {
              try {
                await mobileDriverApi.request(`/partners/deliveries/${jobId}/accept`, {
                  method: 'POST',
                });
                router.push(`/delivery/${jobId}`);
              } catch (err) {
                showToast({
                  title: 'Accept failed',
                  description: err instanceof Error ? err.message : 'Unable to accept job',
                  tone: 'danger',
                });
              }
            }}
          />
        ))
      )}
    </ScrollView>
  );
}
