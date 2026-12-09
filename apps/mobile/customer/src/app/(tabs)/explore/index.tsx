import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { AppEmptyState, OrderCard, OrderReviewPrompt, useToast } from '@org/ui-mobile';
import { mobileCustomerApi } from '../../../lib/auth';

interface CustomerOrderSummary {
  id: string;
  orderNumber?: string;
  status: string;
  totalPaise: number;
  createdAt: string;
  storeName?: string;
}

export default function CustomerExploreOrdersScreen() {
  const { showToast } = useToast();
  const [orders, setOrders] = useState<CustomerOrderSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void mobileCustomerApi
      .request<CustomerOrderSummary[]>('/orders/mine')
      .then(setOrders)
      .catch((err) => {
        showToast({
          title: 'Failed to load orders',
          description: err instanceof Error ? err.message : 'Unable to fetch orders',
          tone: 'danger',
        });
      })
      .finally(() => setLoading(false));
  }, [showToast]);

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
        orders.map((order) => (
          <View key={order.id} className="gap-2">
            <OrderCard
              order={{
                id: order.id,
                orderNumber: order.orderNumber ?? order.id,
                status: order.status as never,
                totalPaise: order.totalPaise,
                createdAt: order.createdAt,
                storeName: order.storeName,
              }}
              onPress={() => router.push(`/orders/${order.id}`)}
            />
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
        ))
      )}
    </ScrollView>
  );
}
