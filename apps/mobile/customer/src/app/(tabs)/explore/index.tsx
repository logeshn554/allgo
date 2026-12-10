import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Button } from 'heroui-native';
import type { OrderSummary } from '@org/types';
import { AppEmptyState, OrderCard, OrderReviewPrompt, useToast } from '@org/ui-mobile';
import { mobileCustomerApi } from '../../../lib/auth';

const PAGE_SIZE = 20;

export default function CustomerExploreOrdersScreen() {
  const { showToast } = useToast();
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);

  const fetchOrders = useCallback(
    async (offset: number, append: boolean) => {
      try {
        const list = await mobileCustomerApi.request<OrderSummary[]>(
          `/orders/mine?limit=${PAGE_SIZE}&offset=${offset}`,
        );
        setOrders((prev) => (append ? [...prev, ...list] : list));
        setHasMore(list.length === PAGE_SIZE);
      } catch (err) {
        showToast({
          title: 'Failed to load orders',
          description: err instanceof Error ? err.message : 'Unable to fetch orders',
          tone: 'danger',
        });
      }
    },
    [showToast],
  );

  useEffect(() => {
    setLoading(true);
    void fetchOrders(0, false).finally(() => setLoading(false));
  }, [fetchOrders]);

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator size="large" />
      </View>
    );
  }

  return (
    <ScrollView className="flex-1 bg-background" contentContainerClassName="gap-4 p-4 pb-8">
      <Text className="text-lg font-semibold text-foreground">Your Orders</Text>
      {orders.length === 0 ? (
        <AppEmptyState
          title="No orders yet"
          description="Your past and active orders will appear here."
        />
      ) : (
        <>
          {orders.map((order) => (
            <View key={order.id} className="gap-2">
              <OrderCard order={order} onSelect={(id) => router.push(`/orders/${id}`)} />
              {order.status === 'delivered' ? (
                <OrderReviewPrompt
                  onSubmit={async (rating, comment) => {
                    try {
                      await mobileCustomerApi.request(`/orders/${order.id}/review`, {
                        method: 'POST',
                        body: JSON.stringify({ rating, comment }),
                      });
                      showToast({ title: 'Review submitted', tone: 'success' });
                    } catch (err) {
                      showToast({
                        title: 'Review failed',
                        description: err instanceof Error ? err.message : 'Unable to submit review',
                        tone: 'danger',
                      });
                    }
                  }}
                />
              ) : null}
            </View>
          ))}
          {hasMore ? (
            <Button
              variant="secondary"
              isDisabled={loadingMore}
              onPress={async () => {
                setLoadingMore(true);
                await fetchOrders(orders.length, true);
                setLoadingMore(false);
              }}
            >
              <Button.Label>{loadingMore ? 'Loading...' : 'Load More Orders'}</Button.Label>
            </Button>
          ) : null}
        </>
      )}
    </ScrollView>
  );
}
