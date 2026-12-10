import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, Text, View } from 'react-native';
interface PartnerEarningSummary {
  id: string;
  sourceType: string;
  sourceId: string;
  grossAmount: string;
  platformCommission: string;
  netAmount: string;
  createdAt: string;
}
import { EarningsList, PayoutCard, useToast } from '@org/ui-mobile';
import { mobileDriverApi } from '../../../lib/auth';

interface EarningsSummary {
  availableBalance?: number | string;
  availableBalancePaise?: number;
  totalEarnings?: number | string;
  items?: PartnerEarningSummary[];
}

export default function DriverEarningsScreen() {
  const { showToast } = useToast();
  const [earnings, setEarnings] = useState<EarningsSummary>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [e] = await Promise.all([
        mobileDriverApi.request<EarningsSummary>('/partners/earnings'),
        mobileDriverApi.request<unknown[]>('/partners/payouts').catch(() => []),
      ]);
      setEarnings(e);
    } catch (err) {
      showToast({
        title: 'Failed to load earnings',
        description: err instanceof Error ? err.message : 'Unable to fetch earnings',
        tone: 'danger',
      });
    }
  }, [showToast]);

  useEffect(() => {
    setLoading(true);
    void loadData().finally(() => setLoading(false));
  }, [loadData]);

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator size="large" />
      </View>
    );
  }

  const items = earnings.items ?? [];
  const availableBalance =
    earnings.availableBalance != null
      ? Number(earnings.availableBalance)
      : (earnings.availableBalancePaise ?? 0) / 100;
  const totalEarnings =
    earnings.totalEarnings != null
      ? Number(earnings.totalEarnings)
      : items.reduce((sum, item) => sum + Number.parseFloat(item.netAmount || '0'), 0);

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerClassName="gap-4 p-4 pb-8"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={async () => {
            setRefreshing(true);
            await loadData();
            setRefreshing(false);
          }}
        />
      }
    >
      <Text className="text-lg font-semibold text-foreground">Earnings & Payouts</Text>
      <PayoutCard
        availableBalance={availableBalance}
        onRequestPayout={async () => {
          try {
            await mobileDriverApi.request('/partners/payouts/request', {
              method: 'POST',
            });
            showToast({ title: 'Payout requested', tone: 'success' });
            await loadData();
          } catch (err) {
            showToast({
              title: 'Payout request failed',
              description: err instanceof Error ? err.message : 'Unable to request payout',
              tone: 'danger',
            });
          }
        }}
      />
      <EarningsList items={items} totalEarnings={totalEarnings} />
    </ScrollView>
  );
}
