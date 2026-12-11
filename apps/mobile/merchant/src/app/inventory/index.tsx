import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { AppEmptyState, StockAdjuster, useToast } from '@org/ui-mobile';
import { mobileMerchantApi } from '../../lib/auth';
import { useSession } from '../../store/session';

interface InventoryItem {
  id: string;
  name: string;
  quantityOnHand?: number | null;
  stockQuantity?: number;
}

export default function MerchantInventoryScreen() {
  const { showToast } = useToast();
  const { identity, refreshIdentity } = useSession();
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);

  const loadInventory = useCallback(async () => {
    try {
      const me = identity ?? (await refreshIdentity());
      const membership = me?.merchantMemberships[0] as
        | { storeId?: string; merchantAccountId?: string; merchantId?: string }
        | undefined;
      let sid = membership?.storeId ?? null;
      if (!sid) {
        const accountId = membership?.merchantAccountId ?? membership?.merchantId;
        if (accountId) {
          const stores = await mobileMerchantApi.request<Array<{ id: string }>>(
            `/merchants/${accountId}/stores`,
          );
          sid = stores[0]?.id ?? null;
        }
      }
      if (!sid) {
        setItems([]);
        return;
      }
      const list = await mobileMerchantApi.request<InventoryItem[]>(
        `/catalog/stores/${sid}/items`,
      );
      setItems(list);
    } catch (err) {
      showToast({
        title: 'Failed to load inventory',
        description: err instanceof Error ? err.message : 'Unable to fetch inventory',
        tone: 'danger',
      });
    }
  }, [identity, refreshIdentity, showToast]);

  useEffect(() => {
    setLoading(true);
    void loadInventory().finally(() => setLoading(false));
  }, [loadInventory]);

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator size="large" />
      </View>
    );
  }

  return (
    <ScrollView className="flex-1 bg-background" contentContainerClassName="gap-4 p-4 pb-8">
      <Text className="text-lg font-semibold text-foreground">Inventory Stock</Text>
      {items.length === 0 ? (
        <AppEmptyState title="No inventory items" description="Add catalog items first." />
      ) : (
        items.map((item) => (
          <StockAdjuster
            key={item.id}
            itemName={item.name}
            currentStock={item.quantityOnHand ?? item.stockQuantity ?? 0}
            onAdjust={async (delta) => {
              const current = item.quantityOnHand ?? item.stockQuantity ?? 0;
              const nextQty = Math.max(0, current + delta);
              try {
                const updated = await mobileMerchantApi.request<{ quantityOnHand?: number }>(
                  `/catalog/items/${item.id}/inventory`,
                  {
                    method: 'PATCH',
                    body: JSON.stringify({
                      delta,
                      reason: delta >= 0 ? 'restock' : 'adjustment',
                    }),
                  },
                );
                const resolvedQty = updated?.quantityOnHand ?? nextQty;
                setItems((prev) =>
                  prev.map((i) =>
                    i.id === item.id
                      ? { ...i, quantityOnHand: resolvedQty, stockQuantity: resolvedQty }
                      : i,
                  ),
                );
              } catch (err) {
                showToast({
                  title: 'Stock update failed',
                  description: err instanceof Error ? err.message : 'Unable to adjust stock',
                  tone: 'danger',
                });
              }
            }}
          />
        ))
      )}
    </ScrollView>
  );
}
