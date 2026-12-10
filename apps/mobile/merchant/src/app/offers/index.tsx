import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, Text, View } from 'react-native';
import { Button, Card, Input } from 'heroui-native';
import { AppEmptyState, BrandHeader, OfferBadge, useToast } from '@org/ui-mobile';
import { mobileMerchantApi } from '../../lib/auth';
import { useSession } from '../../store/session';

interface StoreOffer {
  id: string;
  code?: string;
  title: string;
  discountType?: 'percentage' | 'flat';
  discountValue?: string | number;
  discountPercent?: number;
  discountAmount?: string | number;
  isActive?: boolean;
}

export default function MerchantOffersScreen() {
  const { showToast } = useToast();
  const { identity, refreshIdentity } = useSession();
  const [storeId, setStoreId] = useState<string | null>(null);
  const [offers, setOffers] = useState<StoreOffer[]>([]);
  const [title, setTitle] = useState('');
  const [code, setCode] = useState('');
  const [discountPercent, setDiscountPercent] = useState('15');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const loadOffers = useCallback(async () => {
    try {
      let sid = storeId;
      if (!sid) {
        const me = identity ?? (await refreshIdentity());
        const membership = me?.merchantMemberships[0] as
          | { storeId?: string; merchantAccountId?: string; merchantId?: string }
          | undefined;
        sid = membership?.storeId ?? null;
        if (!sid) {
          const accountId = membership?.merchantAccountId ?? membership?.merchantId;
          if (accountId) {
            const stores = await mobileMerchantApi.request<Array<{ id: string }>>(
              `/merchants/${accountId}/stores`,
            );
            sid = stores[0]?.id ?? null;
          }
        }
        setStoreId(sid);
      }
      if (!sid) {
        setOffers([]);
        return;
      }
      const list = await mobileMerchantApi.request<StoreOffer[]>(
        `/catalog/stores/${sid}/offers`,
      );
      setOffers(list);
    } catch (err) {
      showToast({
        title: 'Failed to load offers',
        description: err instanceof Error ? err.message : 'Unable to fetch store offers',
        tone: 'danger',
      });
    }
  }, [identity, refreshIdentity, showToast, storeId]);

  useEffect(() => {
    setLoading(true);
    void loadOffers().finally(() => setLoading(false));
  }, [loadOffers]);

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
      contentContainerClassName="gap-4 p-4 pb-10"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={async () => {
            setRefreshing(true);
            await loadOffers();
            setRefreshing(false);
          }}
        />
      }
    >
      <BrandHeader roleLabel="Merchant Partner" subtitle="OFFERS & PROMOTIONS" />

      <Card className="rounded-3xl border border-border bg-surface p-4">
        <View className="gap-3">
          <Text className="text-base font-bold text-foreground">Create Store Offer</Text>
          <Input value={title} onChangeText={setTitle} placeholder="Offer title (e.g. Weekend 15% Off)" />
          <Input value={code} onChangeText={setCode} placeholder="Promo code (e.g. ALLGO15)" />
          <Input
            value={discountPercent}
            onChangeText={setDiscountPercent}
            keyboardType="numeric"
            placeholder="Discount %"
          />
          <Button
            className="rounded-full"
            isDisabled={submitting || !storeId || !title.trim()}
            onPress={async () => {
              if (!storeId || !title.trim()) return;
              setSubmitting(true);
              try {
                const now = new Date();
                const endsAt = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
                const pct = Math.min(100, Math.max(1, Number(discountPercent) || 10));
                await mobileMerchantApi.request('/catalog/offers', {
                  method: 'POST',
                  body: JSON.stringify({
                    storeId,
                    title: title.trim(),
                    code: code.trim().toUpperCase() || undefined,
                    discountType: 'percentage',
                    discountValue: pct,
                    startsAt: now.toISOString(),
                    endsAt: endsAt.toISOString(),
                    isActive: true,
                  }),
                });
                setTitle('');
                setCode('');
                showToast({ title: 'Offer published', tone: 'success' });
                await loadOffers();
              } catch (err) {
                showToast({
                  title: 'Failed to create offer',
                  description: err instanceof Error ? err.message : 'Unable to save offer',
                  tone: 'danger',
                });
              } finally {
                setSubmitting(false);
              }
            }}
          >
            <Button.Label>{submitting ? 'Publishing...' : 'Publish Offer'}</Button.Label>
          </Button>
        </View>
      </Card>

      <Text className="text-base font-bold text-foreground">Active Offers</Text>
      {offers.length === 0 ? (
        <AppEmptyState
          title="No active offers"
          description="Create a discount or bundle promo above to boost store orders."
        />
      ) : (
        offers.map((offer) => (
          <Card key={offer.id} className="rounded-3xl border border-border bg-surface p-4">
            <View className="flex-row items-center justify-between gap-2">
              <View className="flex-1 gap-1">
                <Text className="text-sm font-bold text-foreground">{offer.title}</Text>
                {offer.code ? <Text className="text-xs text-muted">Code: {offer.code}</Text> : null}
              </View>
              <View className="items-end gap-2">
                <OfferBadge
                  title={offer.title}
                  code={offer.code}
                  discountLabel={
                    offer.discountType === 'percentage' && offer.discountValue != null
                      ? `${Number(offer.discountValue)}% OFF`
                      : offer.discountType === 'flat' && offer.discountValue != null
                        ? `₹${offer.discountValue} OFF`
                        : offer.discountPercent != null
                          ? `${offer.discountPercent}% OFF`
                          : offer.discountAmount != null
                            ? `₹${offer.discountAmount} OFF`
                            : 'PROMO'
                  }
                />
                <Button
                  size="sm"
                  variant="danger-soft"
                  className="rounded-full"
                  onPress={async () => {
                    try {
                      await mobileMerchantApi.request(`/catalog/offers/${offer.id}`, {
                        method: 'DELETE',
                      });
                      setOffers((prev) => prev.filter((o) => o.id !== offer.id));
                      showToast({ title: 'Offer deactivated', tone: 'info' });
                    } catch (err) {
                      showToast({
                        title: 'Failed to deactivate',
                        description: err instanceof Error ? err.message : 'Unable to deactivate offer',
                        tone: 'danger',
                      });
                    }
                  }}
                >
                  <Button.Label>Deactivate</Button.Label>
                </Button>
              </View>
            </View>
          </Card>
        ))
      )}
    </ScrollView>
  );
}
