import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Button, Card } from 'heroui-native';
import type { DeliveryJobSummary } from '@org/types';
import { AppEmptyState, DeliveryJobCard, useLivePolling, useToast } from '@org/ui-mobile';
import { mobileDriverApi } from '../../../lib/auth';

export default function DriverDeliveriesScreen() {
  const { showToast } = useToast();
  const [activeJobs, setActiveJobs] = useState<DeliveryJobSummary[]>([]);
  const [jobs, setJobs] = useState<DeliveryJobSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadDeliveries = useCallback(async () => {
    try {
      const [activeList, availableList] = await Promise.all([
        mobileDriverApi
          .request<DeliveryJobSummary[]>('/partners/deliveries/active')
          .catch(() => []),
        mobileDriverApi.request<DeliveryJobSummary[]>('/partners/deliveries/available'),
      ]);
      setActiveJobs(activeList);
      setJobs(availableList);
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

  useLivePolling(loadDeliveries, 10_000, true);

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
      {activeJobs.length > 0 ? (
        <View className="gap-3">
          <Text className="text-lg font-semibold text-foreground">Active Deliveries</Text>
          {activeJobs.map((job) => (
            <Card key={job.id} className="rounded-3xl border-2 border-accent bg-surface p-4">
              <View className="gap-2">
                <Text className="text-sm font-bold text-foreground">
                  Delivery #{job.id.slice(0, 8)} · {job.status.replace(/_/g, ' ').toUpperCase()}
                </Text>
                <Button
                  className="rounded-full"
                  onPress={() => router.push(`/delivery/${job.id}`)}
                >
                  <Button.Label>Open Active Delivery</Button.Label>
                </Button>
              </View>
            </Card>
          ))}
        </View>
      ) : null}

      <Text className="text-lg font-semibold text-foreground">Available Deliveries</Text>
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
