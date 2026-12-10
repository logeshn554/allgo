import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, Text, View } from 'react-native';
import type { OrderSummary } from '@org/types';
import { AppEmptyState, BrandHeader, OrderActionBar, OrderCard, useLivePolling, useToast } from '@org/ui-mobile';
import { mobileMerchantApi } from '../../../lib/auth';
import { useSession } from '../../../store/session';

export default function MerchantOrdersScreen() {
  const { showToast } = useToast();
  const { identity, refreshIdentity } = useSession();
  const [storeId, setStoreId] = useState<string | null>(
    (identity?.merchantMemberships[0] as { storeId?: string } | undefined)?.storeId ?? null,
  );
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const resolveStoreId = useCallback(async () => {
    if (storeId) return storeId;
    const me = identity ?? (await refreshIdentity());
    const membership = me?.merchantMemberships[0] as
      | { storeId?: string; merchantAccountId?: string; merchantId?: string }
      | undefined;
    if (membership?.storeId) {
      setStoreId(membership.storeId);
      return membership.storeId;
    }
    const accountId = membership?.merchantAccountId ?? membership?.merchantId;
    if (!accountId) return null;
    const stores = await mobileMerchantApi.request<Array<{ id: string }>>(
      `/merchants/${accountId}/stores`,
    );
    const firstId = stores[0]?.id ?? null;
    setStoreId(firstId);
    return firstId;
  }, [identity, refreshIdentity, storeId]);

  const loadOrders = useCallback(async () => {
    try {
      const sid = await resolveStoreId();
      if (!sid) {
        setOrders([]);
        return;
      }
      const list = await mobileMerchantApi.request<OrderSummary[]>(`/orders/store/${sid}`);
      setOrders(list);
      if (list[0] && !selectedOrderId) {
        setSelectedOrderId(list[0].id);
      }
    } catch (err) {
      showToast({
        title: 'Failed to load orders',
        description: err instanceof Error ? err.message : 'Unable to fetch store orders',
        tone: 'danger',
      });
    }
  }, [resolveStoreId, selectedOrderId, showToast]);

  useEffect(() => {
    setLoading(true);
    void loadOrders().finally(() => setLoading(false));
  }, [loadOrders]);

  useLivePolling(loadOrders, 8_000, true);

  const selectedOrder = orders.find((o) => o.id === selectedOrderId) ?? null;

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
            await loadOrders();
            setRefreshing(false);
          }}
        />
      }
    >
      <BrandHeader roleLabel="Merchant Partner" subtitle="LIVE INCOMING ORDERS" />
      <Text className="text-lg font-bold text-foreground">Live Store Orders</Text>
      {selectedOrder ? (
        <OrderActionBar
          status={selectedOrder.status}
          onTransition={async (nextStatus) => {
            try {
              await mobileMerchantApi.request(`/orders/${selectedOrder.id}/status`, {
                method: 'PATCH',
                body: JSON.stringify({ status: nextStatus }),
              });
              showToast({ title: `Order updated to ${nextStatus}`, tone: 'success' });
              await loadOrders();
            } catch (err) {
              showToast({
                title: 'Status update failed',
                description: err instanceof Error ? err.message : 'Unable to update order',
                tone: 'danger',
              });
            }
          }}
        />
      ) : null}

      {orders.length === 0 ? (
        <AppEmptyState
          title="No orders yet"
          description="Incoming store orders will appear here."
        />
      ) : (
        orders.map((order) => (
          <OrderCard
            key={order.id}
            order={order}
            onSelect={(id) => setSelectedOrderId(id)}
          />
        ))
      )}
    </ScrollView>
  );
}
