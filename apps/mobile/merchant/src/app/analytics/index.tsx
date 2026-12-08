import { ScrollView, Text, View } from 'react-native';
import { KpiGrid, SimpleBarChart } from '@org/ui-mobile';

const ANALYTICS_KPIS = [
  { id: 'gross', label: 'Gross Revenue (7d)', value: '₹80,380' },
  { id: 'orders', label: 'Total Orders (7d)', value: '194' },
  { id: 'conversion', label: 'Conversion Rate', value: '6.4%' },
  { id: 'repeat', label: 'Repeat Customers', value: '42%' },
];

const DAILY_ORDERS = [
  { label: 'Mon', value: 22 },
  { label: 'Tue', value: 25 },
  { label: 'Wed', value: 19 },
  { label: 'Thu', value: 28 },
  { label: 'Fri', value: 36 },
  { label: 'Sat', value: 41 },
  { label: 'Sun', value: 23 },
];

export default function MerchantAnalyticsScreen() {
  return (
    <ScrollView className="flex-1 bg-background" contentContainerClassName="gap-4 p-4">
      <KpiGrid items={ANALYTICS_KPIS} />
      <View className="gap-2">
        <Text className="text-base font-semibold text-foreground">Daily Order Volume</Text>
        <SimpleBarChart data={DAILY_ORDERS} height={140} />
      </View>
    </ScrollView>
  );
}
