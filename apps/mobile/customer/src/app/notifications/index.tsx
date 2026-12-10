import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, View } from 'react-native';
import { AppEmptyState, BrandHeader, NotificationList, useLivePolling, useToast } from '@org/ui-mobile';
import { mobileCustomerApi } from '../../lib/auth';

interface NotificationRecord {
  id: string;
  title: string;
  body: string;
  createdAt: string;
  isRead: boolean;
}

export default function CustomerNotificationsScreen() {
  const { showToast } = useToast();
  const [items, setItems] = useState<NotificationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadNotifications = useCallback(async () => {
    try {
      const list = await mobileCustomerApi.request<NotificationRecord[]>('/notifications');
      setItems(list);
    } catch (err) {
      showToast({
        title: 'Notifications unavailable',
        description: err instanceof Error ? err.message : 'Unable to load notifications',
        tone: 'danger',
      });
    }
  }, [showToast]);

  useEffect(() => {
    setLoading(true);
    void loadNotifications().finally(() => setLoading(false));
  }, [loadNotifications]);

  useLivePolling(loadNotifications, 15_000, true);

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
            await loadNotifications();
            setRefreshing(false);
          }}
        />
      }
    >
      <BrandHeader subtitle="NOTIFICATIONS & UPDATES" />
      {items.length === 0 ? (
        <AppEmptyState
          title="All caught up"
          description="Order status alerts, driver updates, and ride handoffs will appear here."
        />
      ) : (
        <NotificationList
          items={items as never}
          onPressItem={(id: string) => { void (async () => {
            try {
              await mobileCustomerApi.request(`/notifications/${id}/read`, { method: 'PATCH' });
              setItems((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
            } catch {
              // ignore transient read-mark errors
            }
          })(); }}
        />
      )}
    </ScrollView>
  );
}
