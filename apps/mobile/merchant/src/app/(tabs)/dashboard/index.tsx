import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Button } from 'heroui-native';
import type { OrderSummary } from '@org/types';
import { AppEmptyState, BrandHeader, KpiGrid, OrderCard, useLivePolling, useToast } from '@org/ui-mobile';
import { mobileMerchantApi } from '../../../lib/auth';
import { useSession } from '../../../store/session';

export default function MerchantDashboardScreen() {
  const { showToast } = useToast();
  const { identity, refreshIdentity } = useSession();
  const [orders, setOrders] = useState<OrderSummary[]>([]);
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
      const list = await mobileMerchantApi.request<OrderSummary[]>(`/orders/store/${sid}`);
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

  useLivePolling(loadDashboard, 10_000, true);

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator size="large" />
      </View>
    );
  }

  const pendingCount = orders.filter(
    (o) => o.status === 'confirmed' || o.status === 'merchant_accepted',
  ).length;
  const preparingCount = orders.filter((o) => o.status === 'preparing').length;
  const totalRevenue = orders
    .filter((o) => o.status !== 'cancelled' && o.status !== 'payment_pending')
    .reduce((sum, o) => sum + (Number.parseFloat(o.totalAmount) || 0), 0);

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
      <BrandHeader roleLabel="Merchant Partner" subtitle="LIVE STORE OPERATIONS" />

      <KpiGrid
        items={[
          { id: 'total-orders', label: 'Total Orders', value: String(orders.length) },
          { id: 'pending-orders', label: 'Pending', value: String(pendingCount) },
          { id: 'preparing-orders', label: 'Preparing', value: String(preparingCount) },
          { id: 'revenue', label: 'Revenue', value: `₹${totalRevenue.toFixed(0)}` },
        ]}
      />

      <View className="flex-row gap-2">
        <Button
          size="sm"
          variant="secondary"
          className="flex-1 rounded-full"
          onPress={() => router.push('/offers')}
        >
          <Button.Label>Offers & Promos</Button.Label>
        </Button>
        <Button
          size="sm"
          variant="secondary"
          className="flex-1 rounded-full"
          onPress={() => router.push('/inventory')}
        >
          <Button.Label>Inventory</Button.Label>
        </Button>
      </View>

      <Text className="text-lg font-bold text-foreground">Recent Orders</Text>
      {orders.length === 0 ? (
        <AppEmptyState
          title="No recent orders"
          description="Orders placed for your store will appear here."
        />
      ) : (
        orders.slice(0, 5).map((order) => (
          <OrderCard
            key={order.id}
            order={order}
            onSelect={() => router.push('/(tabs)/orders')}
          />
        ))
      )}
    </ScrollView>
  );
}
