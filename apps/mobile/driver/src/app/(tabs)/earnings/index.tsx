import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, Text, View } from 'react-native';
import { Card } from 'heroui-native';
import { EarningsList, PayoutCard, useToast } from '@org/ui-mobile';
import { mobileDriverApi } from '../../../lib/auth';

interface PartnerEarningSummary {
  id: string;
  sourceType: string;
  sourceId: string;
  grossAmount: string;
  platformCommission: string;
  netAmount: string;
  createdAt: string;
}

interface PartnerPayoutRow {
  id: string;
  amount: string;
  currency: string;
  status: string;
  createdAt: string;
}

interface PartnerRatingRow {
  id: string;
  rating: number;
  comment?: string | null;
  createdAt?: string;
}

interface EarningsSummary {
  todayTotal?: number | string;
  weekTotal?: number | string;
  availableBalance?: number | string;
  totalEarnings?: number | string;
  currency?: string;
  items?: PartnerEarningSummary[];
}

export default function DriverEarningsScreen() {
  const { showToast } = useToast();
  const [earnings, setEarnings] = useState<EarningsSummary>({});
  const [payouts, setPayouts] = useState<PartnerPayoutRow[]>([]);
  const [ratings, setRatings] = useState<PartnerRatingRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [summary, payoutList, ratingList] = await Promise.all([
        mobileDriverApi.request<EarningsSummary>('/partners/earnings/summary'),
        mobileDriverApi.request<PartnerPayoutRow[]>('/partners/payouts').catch(() => []),
        mobileDriverApi.request<PartnerRatingRow[]>('/partners/ratings').catch(() => []),
      ]);
      setEarnings(summary);
      setPayouts(payoutList);
      setRatings(Array.isArray(ratingList) ? ratingList : []);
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
  const availableBalance = Number(earnings.availableBalance ?? 0);
  const totalEarnings = Number(earnings.totalEarnings ?? 0);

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
          if (availableBalance <= 0) {
            showToast({
              title: 'No balance available',
              description: 'Complete deliveries or rides before requesting a payout.',
              tone: 'warning',
            });
            return;
          }
          try {
            await mobileDriverApi.request('/partners/payouts/request', {
              method: 'POST',
              body: JSON.stringify({
                amount: availableBalance,
                currency: earnings.currency ?? 'INR',
              }),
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

      {payouts.length > 0 ? (
        <View className="gap-2">
          <Text className="text-base font-semibold text-foreground">Recent Payout Requests</Text>
          {payouts.slice(0, 5).map((p) => (
            <Card key={p.id} className="rounded-2xl border border-border bg-surface p-3">
              <View className="flex-row items-center justify-between">
                <Text className="text-sm font-semibold text-foreground">
                  {p.currency} {p.amount}
                </Text>
                <Text className="text-xs font-medium capitalize text-muted">{p.status}</Text>
              </View>
            </Card>
          ))}
        </View>
      ) : null}

      <EarningsList items={items} totalEarnings={totalEarnings} />

      <View className="gap-2">
        <View className="flex-row items-center justify-between">
          <Text className="text-base font-semibold text-foreground">Customer Ratings</Text>
          {ratings.length > 0 ? (
            <Text className="text-xs font-bold text-accent">
              {(ratings.reduce((sum, r) => sum + Number(r.rating || 0), 0) / ratings.length).toFixed(1)} ★ ({ratings.length})
            </Text>
          ) : null}
        </View>
        {ratings.length === 0 ? (
          <Card className="rounded-2xl border border-border bg-surface p-3">
            <Text className="text-xs text-muted">No customer ratings yet.</Text>
          </Card>
        ) : (
          ratings.slice(0, 5).map((r) => (
            <Card key={r.id} className="rounded-2xl border border-border bg-surface p-3">
              <View className="gap-1">
                <Text className="text-sm font-bold text-foreground">{r.rating} ★</Text>
                {r.comment ? <Text className="text-xs text-muted">{r.comment}</Text> : null}
              </View>
            </Card>
          ))
        )}
      </View>
    </ScrollView>
  );
}
