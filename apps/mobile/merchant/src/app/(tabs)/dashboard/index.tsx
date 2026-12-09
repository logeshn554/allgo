import { ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Button } from 'heroui-native/button';
import { KpiGrid, OrderCard, SimpleBarChart } from '@org/ui-mobile';

const DASHBOARD_KPIS = [
  { id: 'sales', label: "Today's Sales", value: '₹12,480' },
  { id: 'orders', label: 'Active Orders', value: '8' },
  { id: 'avg', label: 'Avg Order Value', value: '₹415' },
  { id: 'rating', label: 'Store Rating', value: '4.8 ★' },
];

const WEEKLY_REVENUE = [
  { label: 'Mon', value: 8400 },
  { label: 'Tue', value: 9200 },
  { label: 'Wed', value: 7800 },
  { label: 'Thu', value: 11200 },
  { label: 'Fri', value: 14500 },
  { label: 'Sat', value: 16800 },
  { label: 'Sun', value: 12480 },
];

export default function MerchantDashboardScreen() {
  return (
    <ScrollView className="flex-1 bg-background" contentContainerClassName="gap-4 p-4">
      <KpiGrid items={DASHBOARD_KPIS} />

      <View className="gap-2">
        <View className="flex-row items-center justify-between">
          <Text className="text-base font-semibold text-foreground">Weekly Revenue</Text>
          <Button size="sm" variant="tertiary" onPress={() => router.push('/analytics')}>
            View Analytics
          </Button>
        </View>
        <SimpleBarChart data={WEEKLY_REVENUE} />
      </View>

      <View className="gap-2">
        <Text className="text-base font-semibold text-foreground">Recent Order</Text>
        <OrderCard
          order={{
            id: 'ord-1042',
            orderNumber: '1042',
            orderType: 'food',
            status: 'confirmed',
            paymentStatus: 'captured',
            customerId: 'cust-1',
            merchantAccountId: 'merch-1',
            storeId: 'store-1',
            subtotal: '500',
            deliveryFee: '20',
            taxAmount: '20',
            discountAmount: '0',
            totalAmount: '540',
            currency: 'INR',
            createdAt: new Date().toISOString(),
          }}
          actionLabel="Manage"
          onSelect={() => router.push('/(tabs)/orders')}
          onAction={() => router.push('/(tabs)/orders')}
        />
      </View>
    </ScrollView>
  );
}
