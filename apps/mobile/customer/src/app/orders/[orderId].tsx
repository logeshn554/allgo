import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import {
  AppEmptyState,
  OrderDetailHeader,
  OrderItemsList,
  OrderStatusTimeline,
  useToast,
} from '@org/ui-mobile';
import { mobileCustomerApi } from '../../lib/auth';

interface OrderDetail {
  id: string;
  orderNumber?: string;
  status: string;
  totalPaise: number;
  createdAt: string;
  storeName?: string;
  items?: Array<{ id: string; name: string; quantity: number; unitPricePaise: number }>;
}

export default function OrderDetailScreen() {
  const { orderId } = useLocalSearchParams<{ orderId: string }>();
  const { showToast } = useToast();
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadOrder = useCallback(async () => {
    try {
      const orders = await mobileCustomerApi.request<OrderDetail[]>('/orders/mine');
      const found = orders.find((o) => o.id === orderId) ?? null;
      setOrder(found);
    } catch (err) {
      showToast({
        title: 'Failed to load order',
        description: err instanceof Error ? err.message : 'Unable to fetch order',
        tone: 'danger',
      });
    }
  }, [orderId, showToast]);

  useEffect(() => {
    setLoading(true);
    void loadOrder().finally(() => setLoading(false));
  }, [loadOrder]);

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator size="large" />
      </View>
    );
  }

  if (!order) {
    return (
      <View className="flex-1 justify-center bg-background p-4">
        <AppEmptyState
          title="Order not found"
          description="We could not locate this order in your account."
        />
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
            await loadOrder();
            setRefreshing(false);
          }}
        />
      }
    >
      <OrderDetailHeader
        orderNumber={order.orderNumber ?? order.id}
        status={order.status as never}
        createdAt={order.createdAt}
        storeName={order.storeName}
      />
      <OrderStatusTimeline status={order.status as never} />
      {order.items && order.items.length > 0 ? (
        <OrderItemsList items={order.items as never} />
      ) : null}
    </ScrollView>
  );
}
