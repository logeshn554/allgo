import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { AppEmptyState, ItemForm, MerchantItemRow, useToast } from '@org/ui-mobile';
import { mobileMerchantApi } from '../../../lib/auth';
import { useSession } from '../../../store/session';

interface MerchantCatalogItem {
  id: string;
  name: string;
  pricePaise: number;
  isAvailable?: boolean;
}

export default function MerchantProductsScreen() {
  const { showToast } = useToast();
  const { identity, refreshIdentity } = useSession();
  const [storeId, setStoreId] = useState<string | null>(
    (identity?.merchantMemberships[0] as { storeId?: string } | undefined)?.storeId ?? null,
  );
  const [items, setItems] = useState<MerchantCatalogItem[]>([]);
  const [loading, setLoading] = useState(true);

  const loadItems = useCallback(async () => {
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
        setItems([]);
        return;
      }
      const list = await mobileMerchantApi.request<MerchantCatalogItem[]>(
        `/catalog/stores/${sid}/items`,
      );
      setItems(list);
    } catch (err) {
      showToast({
        title: 'Failed to load catalog',
        description: err instanceof Error ? err.message : 'Unable to fetch items',
        tone: 'danger',
      });
    }
  }, [identity, refreshIdentity, showToast, storeId]);

  useEffect(() => {
    setLoading(true);
    void loadItems().finally(() => setLoading(false));
  }, [loadItems]);

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator size="large" />
      </View>
    );
  }

  return (
    <ScrollView className="flex-1 bg-background" contentContainerClassName="gap-5 p-4 pb-8">
      <Text className="text-lg font-semibold text-foreground">Add Catalog Item</Text>
      <ItemForm
        onSubmit={async (values) => {
          if (!storeId) return;
          try {
            await mobileMerchantApi.request('/catalog/items', {
              method: 'POST',
              body: JSON.stringify({ ...values, storeId }),
            });
            showToast({ title: 'Item created', tone: 'success' });
            await loadItems();
          } catch (err) {
            showToast({
              title: 'Create failed',
              description: err instanceof Error ? err.message : 'Unable to create item',
              tone: 'danger',
            });
          }
        }}
      />

      <Text className="text-lg font-semibold text-foreground">Catalog Items</Text>
      {items.length === 0 ? (
        <AppEmptyState title="No items yet" description="Add your first item above." />
      ) : (
        items.map((item) => (
          <MerchantItemRow
            key={item.id}
            item={{
              id: item.id,
              name: item.name,
              pricePaise: item.pricePaise,
              isAvailable: item.isAvailable ?? true,
            } as never}
            onToggleAvailability={async (next) => {
              try {
                await mobileMerchantApi.request(`/catalog/items/${item.id}`, {
                  method: 'PATCH',
                  body: JSON.stringify({ isAvailable: next }),
                });
                setItems((prev) =>
                  prev.map((i) => (i.id === item.id ? { ...i, isAvailable: next } : i)),
                );
              } catch (err) {
                showToast({
                  title: 'Update failed',
                  description: err instanceof Error ? err.message : 'Unable to update item',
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
