import { parseDecimalStringToPaise } from '@org/app-core';

export type CartOrderType = 'food' | 'grocery' | 'product' | 'home_food';

export interface CanonicalCartLineItem {
  lineItemId: string;
  catalogItemId: string;
  variantId: string | null;
  storeId: string;
  name: string;
  unitPricePaise: number;
  quantity: number;
  itemType?: CartOrderType;
  notes?: string | null;
}

export interface CanonicalStoreCart {
  cartId: string;
  storeId: string;
  storeName: string;
  items: CanonicalCartLineItem[];
  itemCount: number;
  subtotalPaise: number;
}

export interface CanonicalCartState {
  cartsByStore: Record<string, CanonicalStoreCart>;
  activeCartStoreId: string | null;
  cartLoading: boolean;
  cartMutatingByKey: Record<string, boolean>;
  cartError: string | null;
}

export interface CartApiAdapter {
  request<T>(path: string, init?: RequestInit): Promise<T>;
}

interface ServerCartMineItem {
  id: string;
  catalogItemId: string;
  variantId?: string | null;
  quantity: number;
  unitPrice: string;
  notes?: string | null;
  itemName: string;
  itemType?: string | null;
}

interface ServerCartMineEntry {
  cartId: string;
  storeId: string;
  storeName: string;
  items: ServerCartMineItem[];
}

interface ServerStoreCartResponse {
  cart: { id: string; storeId: string } | null;
  items: ServerCartMineItem[];
}

interface ServerCartMutationResponse {
  cart: { id: string; storeId: string };
  item: {
    id: string;
    catalogItemId: string;
    variantId?: string | null;
    quantity: number;
    unitPrice: string;
    notes?: string | null;
  };
}

interface ServerPatchCartItemResponse {
  id: string;
  catalogItemId: string;
  variantId?: string | null;
  quantity: number;
  unitPrice: string;
  notes?: string | null;
}

export function normalizeCartOrderType(raw?: string | null): CartOrderType | undefined {
  if (raw === 'food' || raw === 'grocery' || raw === 'product' || raw === 'home_food') {
    return raw;
  }
  return undefined;
}

export function computeStoreCartTotals(
  cartId: string,
  storeId: string,
  storeName: string,
  items: CanonicalCartLineItem[],
): CanonicalStoreCart {
  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const subtotalPaise = items.reduce((sum, item) => sum + item.unitPricePaise * item.quantity, 0);
  return {
    cartId,
    storeId,
    storeName,
    items,
    itemCount,
    subtotalPaise,
  };
}

function mapServerItem(storeId: string, item: ServerCartMineItem): CanonicalCartLineItem {
  return {
    lineItemId: item.id,
    catalogItemId: item.catalogItemId,
    variantId: item.variantId ?? null,
    storeId,
    name: item.itemName,
    unitPricePaise: parseDecimalStringToPaise(item.unitPrice),
    quantity: item.quantity,
    itemType: normalizeCartOrderType(item.itemType),
    notes: item.notes ?? null,
  };
}

export function buildMutationQueueKey(
  storeId: string,
  catalogItemId: string,
  variantId?: string | null,
): string {
  return `${storeId}:${catalogItemId}:${variantId ?? 'base'}`;
}

export function createInitialCanonicalCartState(): CanonicalCartState {
  return {
    cartsByStore: {},
    activeCartStoreId: null,
    cartLoading: false,
    cartMutatingByKey: {},
    cartError: null,
  };
}

function pickFallbackActiveStoreId(
  cartsByStore: Record<string, CanonicalStoreCart>,
  preferred: string | null,
): string | null {
  if (preferred && cartsByStore[preferred] && cartsByStore[preferred].items.length > 0) {
    return preferred;
  }
  const firstKey = Object.keys(cartsByStore)[0];
  return firstKey ?? null;
}

export function createCanonicalCartController(
  api: CartApiAdapter,
  getState: () => CanonicalCartState,
  setState: (updater: (prev: CanonicalCartState) => CanonicalCartState) => void,
) {
  const queues = new Map<string, Promise<unknown>>();
  const storeRevisions = new Map<string, number>();
  let sessionEpoch = 0;
  let activeLoadCount = 0;

  function getStoreRevision(storeId: string): number {
    return storeRevisions.get(storeId) ?? 0;
  }

  function bumpStoreRevision(storeId: string): void {
    storeRevisions.set(storeId, getStoreRevision(storeId) + 1);
  }

  function scheduleQueueCleanup(storeId: string, run: Promise<unknown>): void {
    void (async () => {
      try {
        await run;
      } catch {
        // caller handles rejection
      } finally {
        if (queues.get(storeId) === run) {
          queues.delete(storeId);
        }
      }
    })();
  }

  function enqueue<T>(storeId: string, mutatingKey: string, task: () => Promise<T>): Promise<T> {
    const previous = queues.get(storeId) ?? Promise.resolve();
    const run = previous
      .catch(() => undefined)
      .then(async () => {
        setState((prev) => ({
          ...prev,
          cartError: null,
          cartMutatingByKey: { ...prev.cartMutatingByKey, [mutatingKey]: true },
        }));
        try {
          return await task();
        } finally {
          setState((prev) => {
            const nextMutating = { ...prev.cartMutatingByKey };
            delete nextMutating[mutatingKey];
            return { ...prev, cartMutatingByKey: nextMutating };
          });
        }
      });
    queues.set(storeId, run);
    scheduleQueueCleanup(storeId, run);
    return run;
  }

  async function runWithStoreOrderLock<T>(storeIds: string[], task: () => Promise<T>): Promise<T> {
    // oxlint-disable-next-line unicorn/no-array-sort
    const uniqueSorted = [...new Set(storeIds.filter(Boolean))].sort((a, b) => a.localeCompare(b));
    if (uniqueSorted.length === 0) {
      return task();
    }
    const priors = uniqueSorted.map((id) =>
      (queues.get(id) ?? Promise.resolve()).catch(() => undefined),
    );
    const run = Promise.all(priors).then(() => task());
    for (const id of uniqueSorted) {
      queues.set(id, run);
      scheduleQueueCleanup(id, run);
    }
    return run;
  }

  async function loadAllCarts(): Promise<Record<string, CanonicalStoreCart>> {
    const startEpoch = sessionEpoch;
    const startRevs = new Map(storeRevisions);
    const knownStoresAtStart = Object.keys(getState().cartsByStore);
    activeLoadCount += 1;
    setState((prev) => ({ ...prev, cartLoading: true, cartError: null }));
    try {
      const list = await api.request<ServerCartMineEntry[]>('/cart/mine');
      if (sessionEpoch !== startEpoch) {
        return getState().cartsByStore;
      }
      const serverByStore: Record<string, CanonicalStoreCart> = {};
      for (const entry of list) {
        if (!entry.items || entry.items.length === 0) continue;
        const mapped = entry.items.map((item) => mapServerItem(entry.storeId, item));
        serverByStore[entry.storeId] = computeStoreCartTotals(
          entry.cartId,
          entry.storeId,
          entry.storeName,
          mapped,
        );
      }
      let committed: Record<string, CanonicalStoreCart> = {};
      setState((prev) => {
        const nextByStore: Record<string, CanonicalStoreCart> = { ...prev.cartsByStore };
        const allStoreIds = new Set([
          ...knownStoresAtStart,
          ...Object.keys(prev.cartsByStore),
          ...Object.keys(serverByStore),
        ]);
        for (const storeId of allStoreIds) {
          const startedRev = startRevs.get(storeId) ?? 0;
          const currentRev = getStoreRevision(storeId);
          if (currentRev !== startedRev) {
            continue;
          }
          const serverCart = serverByStore[storeId];
          if (serverCart) {
            nextByStore[storeId] = serverCart;
          } else {
            delete nextByStore[storeId];
          }
        }
        committed = nextByStore;
        return {
          ...prev,
          cartsByStore: nextByStore,
          activeCartStoreId: pickFallbackActiveStoreId(nextByStore, prev.activeCartStoreId),
          cartError: null,
        };
      });
      return committed;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to load cart';
      setState((prev) => ({ ...prev, cartError: message }));
      throw err;
    } finally {
      activeLoadCount = Math.max(0, activeLoadCount - 1);
      setState((prev) => ({ ...prev, cartLoading: activeLoadCount > 0 }));
    }
  }

  async function loadStoreCart(
    storeId: string,
    storeNameHint?: string,
  ): Promise<CanonicalStoreCart | null> {
    const startEpoch = sessionEpoch;
    const startRev = getStoreRevision(storeId);
    activeLoadCount += 1;
    setState((prev) => ({ ...prev, cartLoading: true, cartError: null }));
    try {
      const res = await api.request<ServerStoreCartResponse>(`/cart/${storeId}`);
      if (sessionEpoch !== startEpoch || getStoreRevision(storeId) !== startRev) {
        return getState().cartsByStore[storeId] ?? null;
      }
      if (!res.cart || res.items.length === 0) {
        setState((prev) => {
          const nextByStore = { ...prev.cartsByStore };
          delete nextByStore[storeId];
          return {
            ...prev,
            cartsByStore: nextByStore,
            activeCartStoreId: pickFallbackActiveStoreId(nextByStore, prev.activeCartStoreId),
            cartError: null,
          };
        });
        return null;
      }

      const prevStore = getState().cartsByStore[storeId];
      const storeName = prevStore?.storeName || storeNameHint || 'Store';
      const mapped = res.items.map((item) => {
        const existing = prevStore?.items.find((i) => i.lineItemId === item.id);
        const mappedItem = mapServerItem(storeId, item);
        return {
          ...mappedItem,
          itemType: mappedItem.itemType ?? existing?.itemType,
        };
      });
      const updatedStoreCart = computeStoreCartTotals(res.cart.id, storeId, storeName, mapped);
      setState((prev) => ({
        ...prev,
        cartsByStore: { ...prev.cartsByStore, [storeId]: updatedStoreCart },
        activeCartStoreId: prev.activeCartStoreId ?? storeId,
        cartError: null,
      }));
      return updatedStoreCart;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to load store cart';
      setState((prev) => ({ ...prev, cartError: message }));
      throw err;
    } finally {
      activeLoadCount = Math.max(0, activeLoadCount - 1);
      setState((prev) => ({ ...prev, cartLoading: activeLoadCount > 0 }));
    }
  }

  async function addItemToCart(input: {
    storeId: string;
    storeName?: string;
    catalogItemId: string;
    variantId?: string | null;
    name: string;
    itemType?: CartOrderType;
    delta?: number;
    notes?: string;
  }): Promise<CanonicalCartLineItem> {
    const mutatingKey = buildMutationQueueKey(input.storeId, input.catalogItemId, input.variantId);
    return enqueue(input.storeId, mutatingKey, async () => {
      const delta = Math.max(1, input.delta ?? 1);
      const currentStore = getState().cartsByStore[input.storeId];
      const existing = currentStore?.items.find(
        (i) =>
          i.catalogItemId === input.catalogItemId &&
          (i.variantId ?? null) === (input.variantId ?? null),
      );
      const targetQuantity = Math.min(50, (existing?.quantity ?? 0) + delta);

      try {
        const res = await api.request<ServerCartMutationResponse>('/cart/items', {
          method: 'POST',
          body: JSON.stringify({
            storeId: input.storeId,
            catalogItemId: input.catalogItemId,
            ...(input.variantId ? { variantId: input.variantId } : {}),
            quantity: targetQuantity,
            ...(input.notes ? { notes: input.notes } : {}),
          }),
        });

        const updatedLine: CanonicalCartLineItem = {
          lineItemId: res.item.id,
          catalogItemId: res.item.catalogItemId,
          variantId: res.item.variantId ?? input.variantId ?? null,
          storeId: input.storeId,
          name: existing?.name || input.name,
          unitPricePaise: parseDecimalStringToPaise(res.item.unitPrice),
          quantity: res.item.quantity,
          itemType: input.itemType ?? existing?.itemType,
          notes: res.item.notes ?? null,
        };

        bumpStoreRevision(input.storeId);
        setState((prev) => {
          const prevStore = prev.cartsByStore[input.storeId];
          const prevItems = prevStore?.items ?? [];
          const hasLine = prevItems.some((i) => i.lineItemId === updatedLine.lineItemId);
          const nextItems = hasLine
            ? prevItems.map((i) => (i.lineItemId === updatedLine.lineItemId ? updatedLine : i))
            : [...prevItems, updatedLine];
          const nextStoreCart = computeStoreCartTotals(
            res.cart.id,
            input.storeId,
            prevStore?.storeName || input.storeName || 'Store',
            nextItems,
          );
          return {
            ...prev,
            cartsByStore: { ...prev.cartsByStore, [input.storeId]: nextStoreCart },
            activeCartStoreId: input.storeId,
            cartError: null,
          };
        });

        return updatedLine;
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unable to add item to cart';
        setState((prev) => ({ ...prev, cartError: message }));
        throw err;
      }
    });
  }

  async function removeLineItem(input: { storeId: string; lineItemId: string }): Promise<void> {
    const existingLine = getState().cartsByStore[input.storeId]?.items.find(
      (i) => i.lineItemId === input.lineItemId,
    );
    const mutatingKey = existingLine
      ? buildMutationQueueKey(input.storeId, existingLine.catalogItemId, existingLine.variantId)
      : `${input.storeId}:${input.lineItemId}`;

    return enqueue(input.storeId, mutatingKey, async () => {
      try {
        await api.request(`/cart/items/${input.lineItemId}`, { method: 'DELETE' });
        bumpStoreRevision(input.storeId);
        setState((prev) => {
          const prevStore = prev.cartsByStore[input.storeId];
          if (!prevStore) return prev;
          const nextItems = prevStore.items.filter((i) => i.lineItemId !== input.lineItemId);
          const nextByStore = { ...prev.cartsByStore };
          if (nextItems.length === 0) {
            delete nextByStore[input.storeId];
          } else {
            nextByStore[input.storeId] = computeStoreCartTotals(
              prevStore.cartId,
              input.storeId,
              prevStore.storeName,
              nextItems,
            );
          }
          return {
            ...prev,
            cartsByStore: nextByStore,
            activeCartStoreId: pickFallbackActiveStoreId(nextByStore, prev.activeCartStoreId),
            cartError: null,
          };
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unable to remove item from cart';
        setState((prev) => ({ ...prev, cartError: message }));
        throw err;
      }
    });
  }

  async function updateLineQuantity(input: {
    storeId: string;
    lineItemId: string;
    quantity: number;
    notes?: string;
  }): Promise<CanonicalCartLineItem | null> {
    if (input.quantity <= 0) {
      await removeLineItem({ storeId: input.storeId, lineItemId: input.lineItemId });
      return null;
    }

    const existingLine = getState().cartsByStore[input.storeId]?.items.find(
      (i) => i.lineItemId === input.lineItemId,
    );
    const mutatingKey = existingLine
      ? buildMutationQueueKey(input.storeId, existingLine.catalogItemId, existingLine.variantId)
      : `${input.storeId}:${input.lineItemId}`;

    return enqueue(input.storeId, mutatingKey, async () => {
      const clampedQty = Math.min(50, Math.max(1, Math.trunc(input.quantity)));
      try {
        const updated = await api.request<ServerPatchCartItemResponse>(
          `/cart/items/${input.lineItemId}`,
          {
            method: 'PATCH',
            body: JSON.stringify({
              quantity: clampedQty,
              ...(input.notes !== undefined ? { notes: input.notes } : {}),
            }),
          },
        );

        let resultLine: CanonicalCartLineItem | null = null;
        bumpStoreRevision(input.storeId);
        setState((prev) => {
          const prevStore = prev.cartsByStore[input.storeId];
          if (!prevStore) return prev;
          const nextItems = prevStore.items.map((i) => {
            if (i.lineItemId !== input.lineItemId) return i;
            resultLine = {
              ...i,
              variantId: updated.variantId ?? i.variantId,
              unitPricePaise: parseDecimalStringToPaise(updated.unitPrice),
              quantity: updated.quantity,
              notes: updated.notes ?? i.notes,
            };
            return resultLine;
          });
          return {
            ...prev,
            cartsByStore: {
              ...prev.cartsByStore,
              [input.storeId]: computeStoreCartTotals(
                prevStore.cartId,
                input.storeId,
                prevStore.storeName,
                nextItems,
              ),
            },
            cartError: null,
          };
        });
        return resultLine;
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unable to update quantity';
        setState((prev) => ({ ...prev, cartError: message }));
        throw err;
      }
    });
  }

  async function clearStoreCart(storeId: string): Promise<void> {
    return enqueue(storeId, `${storeId}:clear`, async () => {
      try {
        await api.request(`/cart/${storeId}`, { method: 'DELETE' });
        bumpStoreRevision(storeId);
        setState((prev) => {
          const nextByStore = { ...prev.cartsByStore };
          delete nextByStore[storeId];
          return {
            ...prev,
            cartsByStore: nextByStore,
            activeCartStoreId: pickFallbackActiveStoreId(nextByStore, prev.activeCartStoreId),
            cartError: null,
          };
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unable to clear cart';
        setState((prev) => ({ ...prev, cartError: message }));
        throw err;
      }
    });
  }

  function clearCachedStoreCart(storeId: string): void {
    bumpStoreRevision(storeId);
    setState((prev) => {
      const nextByStore = { ...prev.cartsByStore };
      delete nextByStore[storeId];
      return {
        ...prev,
        cartsByStore: nextByStore,
        activeCartStoreId: pickFallbackActiveStoreId(nextByStore, prev.activeCartStoreId),
      };
    });
  }

  function clearAllCachedCarts(): void {
    sessionEpoch += 1;
    storeRevisions.clear();
    setState(() => createInitialCanonicalCartState());
  }

  function setActiveCartStore(storeId: string | null): void {
    setState((prev) => ({ ...prev, activeCartStoreId: storeId }));
  }

  return {
    loadAllCarts,
    loadStoreCart,
    addItemToCart,
    updateLineQuantity,
    removeLineItem,
    clearStoreCart,
    clearCachedStoreCart,
    clearAllCachedCarts,
    setActiveCartStore,
    runWithStoreOrderLock,
  };
}
