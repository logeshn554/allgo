import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, Text, View } from 'react-native';
import type { OrderSummary } from '@org/types';
import { AppEmptyState, BrandHeader, KpiGrid, SimpleBarChart, useToast } from '@org/ui-mobile';
import { mobileMerchantApi } from '../../lib/auth';
import { useSession } from '../../store/session';

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export default function MerchantAnalyticsScreen() {
  const { showToast } = useToast();
  const { identity, refreshIdentity } = useSession();
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadAnalytics = useCallback(async () => {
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
        title: 'Analytics unavailable',
        description: err instanceof Error ? err.message : 'Unable to fetch store order history',
        tone: 'danger',
      });
    }
  }, [identity, refreshIdentity, showToast]);

  useEffect(() => {
    setLoading(true);
    void loadAnalytics().finally(() => setLoading(false));
  }, [loadAnalytics]);

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator size="large" />
      </View>
    );
  }

  const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const recentOrders = orders.filter((o) => new Date(o.createdAt).getTime() >= sevenDaysAgo);
  const paidRecentOrders = recentOrders.filter(
    (o) => o.status !== 'cancelled' && o.status !== 'payment_pending',
  );
  const grossRevenue = paidRecentOrders.reduce(
    (sum, o) => sum + (Number.parseFloat(o.totalAmount) || 0),
    0,
  );
  const deliveredCount = recentOrders.filter((o) => o.status === 'delivered').length;
  const completionRate =
    recentOrders.length > 0 ? Math.round((deliveredCount / recentOrders.length) * 100) : 0;
  const avgOrderValue =
    paidRecentOrders.length > 0 ? Math.round(grossRevenue / paidRecentOrders.length) : 0;

  const dailyBuckets = DAY_LABELS.map((label, dayIdx) => ({
    label,
    value: recentOrders.filter((o) => new Date(o.createdAt).getDay() === dayIdx).length,
  }));

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerClassName="gap-4 p-4 pb-8"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={async () => {
            setRefreshing(true);
            await loadAnalytics();
            setRefreshing(false);
          }}
        />
      }
    >
      <BrandHeader roleLabel="Merchant Partner" subtitle="LIVE 7-DAY ANALYTICS" />

      {orders.length === 0 ? (
        <AppEmptyState
          title="No analytics data yet"
          description="Revenue and order volume charts will populate automatically once customers place orders."
        />
      ) : (
        <>
          <KpiGrid
            items={[
              { id: 'gross', label: 'Gross Revenue (7d)', value: `₹${grossRevenue.toFixed(0)}` },
              { id: 'orders', label: 'Orders (7d)', value: String(recentOrders.length) },
              { id: 'completion', label: 'Delivered Rate', value: `${completionRate}%` },
              { id: 'aov', label: 'Avg Order Value', value: `₹${avgOrderValue}` },
            ]}
          />
          <View className="gap-2">
            <Text className="text-base font-bold text-foreground">Daily Order Volume (7d)</Text>
            <SimpleBarChart data={dailyBuckets} height={140} />
          </View>
        </>
      )}
    </ScrollView>
  );
}
