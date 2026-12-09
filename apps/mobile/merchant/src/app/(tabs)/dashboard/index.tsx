import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { AppEmptyState, KpiGrid, OrderCard, useToast } from '@org/ui-mobile';
import { mobileMerchantApi } from '../../../lib/auth';
import { useSession } from '../../../store/session';

interface DashboardOrder {
  id: string;
  orderNumber?: string;
  status: string;
  totalPaise: number;
  createdAt: string;
}

export default function MerchantDashboardScreen() {
  const { showToast } = useToast();
  const { identity, refreshIdentity } = useSession();
  const [orders, setOrders] = useState<DashboardOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadDashboard = useCallback(async () => {
    try {
      const me = identity ?? (await refreshIdentity());
      const membership = me?.merchantMemberships[0] as
        | { storeId?: string; merchantAccountId?: string; merchantId?: string }
        | undefined;
      let sid = membership?.storeId ?? null;
      if (!sid) {
        const accountId = membership?.merchantAccountId ?? membership?.merchantId;
        if (accountId) {
          const stores = await mobileMerchantApi.request<Array<{ id: string }>>(
            `/merchants/${accountId}/stores`,
          );
          sid = stores[0]?.id ?? null;
        }
      }
      if (!sid) {
        setOrders([]);
        return;
      }
      const list = await mobileMerchantApi.request<DashboardOrder[]>(`/orders/store/${sid}`);
      setOrders(list);
    } catch (err) {
      showToast({
        title: 'Dashboard load failed',
        description: err instanceof Error ? err.message : 'Unable to fetch store orders',
        tone: 'danger',
      });
    }
  }, [identity, refreshIdentity, showToast]);

  useEffect(() => {
    setLoading(true);
    void loadDashboard().finally(() => setLoading(false));
  }, [loadDashboard]);

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator size="large" />
      </View>
    );
  }

  const pendingCount = orders.filter((o) => o.status === 'pending').length;
  const preparingCount = orders.filter((o) => o.status === 'preparing').length;
  const totalRevenuePaise = orders.reduce((sum, o) => sum + (o.totalPaise ?? 0), 0);

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerClassName="gap-4 p-4 pb-8"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={async () => {
            setRefreshing(true);
            await loadDashboard();
            setRefreshing(false);
          }}
        />
      }
    >
      <KpiGrid
        items={[
          { label: 'Total Orders', value: String(orders.length) },
          { label: 'Pending', value: String(pendingCount) },
          { label: 'Preparing', value: String(preparingCount) },
          { label: 'Revenue', value: `₹${(totalRevenuePaise / 100).toFixed(0)}` },
        ]}
      />

      <Text className="text-lg font-semibold text-foreground">Recent Orders</Text>
      {orders.length === 0 ? (
        <AppEmptyState
          title="No recent orders"
          description="Orders placed for your store will appear here."
        />
      ) : (
        orders.slice(0, 5).map((order) => (
          <OrderCard
            key={order.id}
            order={{
              id: order.id,
              orderNumber: order.orderNumber ?? order.id,
              status: order.status as never,
              totalPaise: order.totalPaise,
              createdAt: order.createdAt,
            }}
            onPress={() => router.push('/(tabs)/orders')}
          />
        ))
      )}
    </ScrollView>
  );
}
