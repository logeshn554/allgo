import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import type { OrderSummary } from '@org/types';
import {
  AppEmptyState,
  BrandHeader,
  OrderDetailHeader,
  OrderItemsList,
  OrderStatusTimeline,
  RideHandoffBanner,
  useLivePolling,
  useToast,
} from '@org/ui-mobile';
import { mobileCustomerApi } from '../../lib/auth';

interface OrderDetail extends OrderSummary {
  deliveryJobId?: string | null;
  items?: Array<{ id: string; name: string; quantity: number; unitPrice: number | string }>;
}

interface RideEligibilityResponse {
  eligible: boolean;
  expiresAt?: string | null;
  partnerName?: string | null;
}

export default function OrderDetailScreen() {
  const { orderId } = useLocalSearchParams<{ orderId: string }>();
  const { showToast } = useToast();
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [handoff, setHandoff] = useState<RideEligibilityResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadOrder = useCallback(async () => {
    try {
      const orders = await mobileCustomerApi.request<OrderDetail[]>('/orders/mine');
      const found = orders.find((o) => o.id === orderId) ?? null;
      setOrder(found);

      if (found?.status === 'delivered' && found.deliveryJobId) {
        const eligibility = await mobileCustomerApi
          .request<RideEligibilityResponse>(
            `/partners/deliveries/${found.deliveryJobId}/ride-eligibility`,
          )
          .catch(() => null);
        setHandoff(eligibility);
      } else {
        setHandoff(null);
      }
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

  const isTerminal =
    order?.status === 'cancelled' || order?.status === 'refunded';
  useLivePolling(loadOrder, 8_000, Boolean(orderId) && !isTerminal);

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
      <BrandHeader subtitle="LIVE ORDER TRACKING" />

      {handoff?.eligible && handoff.expiresAt && order.deliveryJobId ? (
        <RideHandoffBanner
          mode="customer"
          expiresAt={handoff.expiresAt}
          partnerName={handoff.partnerName ?? undefined}
          onPrimaryAction={() =>
            router.push(`/rides?deliveryJobId=${order.deliveryJobId ?? ''}`)
          }
        />
      ) : null}

      <OrderDetailHeader order={order} />
      <OrderStatusTimeline status={order.status} />
      {order.items && order.items.length > 0 ? (
        <OrderItemsList items={order.items as never} />
      ) : null}
    </ScrollView>
  );
}
