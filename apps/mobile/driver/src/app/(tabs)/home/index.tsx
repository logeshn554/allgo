import { useCallback, useEffect, useState } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { AppEmptyState, DutyToggle, JobOfferCard, useToast } from '@org/ui-mobile';
import { mobileDriverApi } from '../../../lib/auth';
import { useSession } from '../../../store/session';

interface AvailableDeliveryJob {
  id: string;
  pickupAddress?: string;
  dropoffAddress?: string;
  payoutPaise?: number;
  distanceKm?: number;
}

export default function DriverHomeScreen() {
  const { showToast } = useToast();
  const { identity, refreshIdentity } = useSession();
  const [isOnline, setIsOnline] = useState(
    Boolean((identity?.mobilityPartner as { isOnline?: boolean } | null)?.isOnline),
  );
  const [jobs, setJobs] = useState<AvailableDeliveryJob[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const loadJobs = useCallback(async () => {
    if (!isOnline) {
      setJobs([]);
      return;
    }
    try {
      const list = await mobileDriverApi.request<AvailableDeliveryJob[]>(
        '/partners/deliveries/available',
      );
      setJobs(list);
    } catch {
      // ignore transient polling errors
    }
  }, [isOnline]);

  useEffect(() => {
    if (!identity) {
      void refreshIdentity().then((me) => {
        const online = Boolean((me?.mobilityPartner as { isOnline?: boolean } | null)?.isOnline);
        setIsOnline(online);
      });
    }
  }, [identity, refreshIdentity]);

  useEffect(() => {
    void loadJobs();
  }, [loadJobs]);

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerClassName="gap-4 p-4 pb-8"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={async () => {
            setRefreshing(true);
            await loadJobs();
            setRefreshing(false);
          }}
        />
      }
    >
      <DutyToggle
        isOnline={isOnline}
        onToggle={async (next) => {
          try {
            await mobileDriverApi.request('/partners/availability', {
              method: 'PATCH',
              body: JSON.stringify({ isOnline: next }),
            });
            setIsOnline(next);
            showToast({
              title: next ? 'You are online' : 'You are offline',
              tone: 'info',
            });
          } catch (err) {
            showToast({
              title: 'Availability update failed',
              description: err instanceof Error ? err.message : 'Unable to update duty status',
              tone: 'danger',
            });
          }
        }}
      />

      <Text className="text-lg font-semibold text-foreground">Available Offers</Text>
      {!isOnline ? (
        <AppEmptyState
          title="You are offline"
          description="Go online to start receiving delivery offers."
        />
      ) : jobs.length === 0 ? (
        <AppEmptyState
          title="No offers right now"
          description="Pull down to refresh for new delivery requests."
        />
      ) : (
        <View className="gap-3">
          {jobs.map((job) => (
            <JobOfferCard
              key={job.id}
              offer={{
                id: job.id,
                pickupAddress: job.pickupAddress ?? 'Pickup',
                dropoffAddress: job.dropoffAddress ?? 'Dropoff',
                payoutPaise: job.payoutPaise ?? 0,
                distanceKm: job.distanceKm ?? 0,
              } as never}
              onAccept={async () => {
                try {
                  await mobileDriverApi.request(`/partners/deliveries/${job.id}/accept`, {
                    method: 'POST',
                  });
                  router.push(`/delivery/${job.id}`);
                } catch (err) {
                  showToast({
                    title: 'Accept failed',
                    description: err instanceof Error ? err.message : 'Unable to accept job',
                    tone: 'danger',
                  });
                }
              }}
              onDecline={() => {
                setJobs((prev) => prev.filter((j) => j.id !== job.id));
              }}
            />
          ))}
        </View>
      )}
    </ScrollView>
  );
}
