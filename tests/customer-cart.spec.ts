import { describe, expect, it, vi } from 'vitest';
import { formatPaiseAsInr, paiseToRupees, parseDecimalStringToPaise } from '@org/app-core';
import {
  createCanonicalCartController,
  createInitialCanonicalCartState,
  type CanonicalCartState,
  type CartApiAdapter,
} from '../apps/mobile/customer/src/store/canonical-cart';

function createDeferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function createCartHarness(api: CartApiAdapter) {
  let state: CanonicalCartState = createInitialCanonicalCartState();
  const setState = (updater: (prev: CanonicalCartState) => CanonicalCartState) => {
    state = updater(state);
  };
  const controller = createCanonicalCartController(api, () => state, setState);
  return {
    getState: () => state,
    controller,
  };
}

describe('Exact paise money conversion', () => {
  it('parses valid decimal INR strings with half-up rounding for extra decimals and round-trips cleanly', () => {
    const cases: Array<[string, number, number, string]> = [
      ['0.01', 1, 0.01, '0.01'],
      ['1.00', 100, 1, '1.00'],
      ['1.005', 101, 1.01, '1.01'],
      ['2.675', 268, 2.68, '2.68'],
      ['10.50', 1050, 10.5, '10.50'],
      ['19.99', 1999, 19.99, '19.99'],
      ['99.99', 9999, 99.99, '99.99'],
      ['100.00', 10000, 100, '100.00'],
      ['149.50', 14950, 149.5, '149.50'],
      ['25', 2500, 25, '25.00'],
      ['10.125', 1013, 10.13, '10.13'],
      ['10.124', 1012, 10.12, '10.12'],
      ['99999999.99', 9999999999, 99999999.99, '99999999.99'],
    ];

    for (const [input, expectedPaise, expectedRupees, expectedFormatted] of cases) {
      const paise = parseDecimalStringToPaise(input);
      expect(paise).toBe(expectedPaise);
      expect(paiseToRupees(paise)).toBe(expectedRupees);
      expect(formatPaiseAsInr(paise)).toBe(expectedFormatted);
    }

    expect(paiseToRupees(1999 * 3)).toBe(59.97);
  });

  it('rejects malformed, negative, trailing-dot, and overflow monetary strings', () => {
    for (const invalid of ['', '   ', 'invalid', '12.34.56', '-', '-10.00', '10.', '.50']) {
      expect(() => parseDecimalStringToPaise(invalid)).toThrow(RangeError);
    }
    expect(() => parseDecimalStringToPaise('90071992547410.00')).toThrow(RangeError);
    expect(() => paiseToRupees(-1)).toThrow(RangeError);
    expect(() => formatPaiseAsInr(1.5)).toThrow(RangeError);
  });
});

describe('Canonical multi-store server-backed cart', () => {
  it('hydrates multiple store carts via GET /cart/mine and preserves variantId', async () => {
    const api: CartApiAdapter = {
      request: vi.fn().mockResolvedValue([
        {
          cartId: 'cart-a',
          storeId: 'store-a',
          storeName: 'Alpha Foods',
          items: [
            {
              id: 'line-a1',
              catalogItemId: 'item-1',
              variantId: 'var-large',
              quantity: 2,
              unitPrice: '149.50',
              itemName: 'Dosa',
              itemType: 'food',
            },
          ],
        },
        {
          cartId: 'cart-b',
          storeId: 'store-b',
          storeName: 'Beta Mart',
          items: [
            {
              id: 'line-b1',
              catalogItemId: 'item-2',
              variantId: null,
              quantity: 1,
              unitPrice: '19.99',
              itemName: 'Milk',
              itemType: 'grocery',
            },
          ],
        },
      ]),
    };

    const { getState, controller } = createCartHarness(api);
    await controller.loadAllCarts();

    expect(Object.keys(getState().cartsByStore)).toEqual(['store-a', 'store-b']);
    expect(getState().cartsByStore['store-a']?.subtotalPaise).toBe(29900);
    expect(getState().cartsByStore['store-a']?.items[0]?.variantId).toBe('var-large');
    expect(getState().cartsByStore['store-b']?.subtotalPaise).toBe(1999);
  });

  it('loads empty store cart cleanly via GET /cart/:storeId', async () => {
    const api: CartApiAdapter = {
      request: vi.fn().mockResolvedValue({ cart: null, items: [] }),
    };
    const { getState, controller } = createCartHarness(api);
    const res = await controller.loadStoreCart('store-a', 'Alpha Foods');
    expect(res).toBeNull();
    expect(getState().cartsByStore['store-a']).toBeUndefined();
  });

  it('serializes rapid repeated additions so POST /cart/items increments 1 -> 2 -> 3', async () => {
    const postedQuantities: number[] = [];
    const api: CartApiAdapter = {
      request: vi.fn().mockImplementation(async (_path: string, init?: RequestInit) => {
        const body = JSON.parse(String(init?.body ?? '{}')) as {
          catalogItemId: string;
          quantity: number;
        };
        postedQuantities.push(body.quantity);
        await new Promise((r) => setTimeout(r, 5));
        return {
          cart: { id: 'cart-a', storeId: 'store-a' },
          item: {
            id: 'line-1',
            catalogItemId: body.catalogItemId,
            variantId: null,
            quantity: body.quantity,
            unitPrice: '80.00',
          },
        };
      }),
    };

    const { getState, controller } = createCartHarness(api);
    await Promise.all([
      controller.addItemToCart({
        storeId: 'store-a',
        storeName: 'Alpha Foods',
        catalogItemId: 'item-1',
        name: 'Idli',
        itemType: 'food',
      }),
      controller.addItemToCart({
        storeId: 'store-a',
        storeName: 'Alpha Foods',
        catalogItemId: 'item-1',
        name: 'Idli',
        itemType: 'food',
      }),
      controller.addItemToCart({
        storeId: 'store-a',
        storeName: 'Alpha Foods',
        catalogItemId: 'item-1',
        name: 'Idli',
        itemType: 'food',
      }),
    ]);

    expect(postedQuantities).toEqual([1, 2, 3]);
    expect(getState().cartsByStore['store-a']?.items[0]?.quantity).toBe(3);
    expect(getState().cartsByStore['store-a']?.subtotalPaise).toBe(24000);
  });

  it('updates quantity via PATCH /cart/items/:lineItemId and removes via DELETE on qty <= 0', async () => {
    const calls: Array<{ path: string; method?: string }> = [];
    const api: CartApiAdapter = {
      request: vi.fn().mockImplementation(async (path: string, init?: RequestInit) => {
        calls.push({ path, method: init?.method });
        if (path === '/cart/items' && init?.method === 'POST') {
          return {
            cart: { id: 'cart-a', storeId: 'store-a' },
            item: {
              id: 'line-99',
              catalogItemId: 'item-1',
              variantId: 'var-1',
              quantity: 1,
              unitPrice: '100.00',
            },
          };
        }
        if (path === '/cart/items/line-99' && init?.method === 'PATCH') {
          return {
            id: 'line-99',
            catalogItemId: 'item-1',
            variantId: 'var-1',
            quantity: 4,
            unitPrice: '100.00',
          };
        }
        if (path === '/cart/items/line-99' && init?.method === 'DELETE') {
          return { removed: true };
        }
        return {};
      }),
    };

    const { getState, controller } = createCartHarness(api);
    await controller.addItemToCart({
      storeId: 'store-a',
      catalogItemId: 'item-1',
      variantId: 'var-1',
      name: 'Biryani',
    });
    await controller.updateLineQuantity({
      storeId: 'store-a',
      lineItemId: 'line-99',
      quantity: 4,
    });
    expect(getState().cartsByStore['store-a']?.items[0]?.quantity).toBe(4);
    expect(getState().cartsByStore['store-a']?.items[0]?.variantId).toBe('var-1');

    await controller.updateLineQuantity({
      storeId: 'store-a',
      lineItemId: 'line-99',
      quantity: 0,
    });
    expect(getState().cartsByStore['store-a']).toBeUndefined();
    expect(calls.map((c) => `${c.method} ${c.path}`)).toEqual([
      'POST /cart/items',
      'PATCH /cart/items/line-99',
      'DELETE /cart/items/line-99',
    ]);
  });

  it('preserves other store carts during store switching and handles failure + retry safely', async () => {
    let failNext = true;
    const api: CartApiAdapter = {
      request: vi.fn().mockImplementation(async (path: string, init?: RequestInit) => {
        if (path === '/cart/items' && failNext) {
          failNext = false;
          throw new Error('Network offline');
        }
        if (path === '/cart/items') {
          const body = JSON.parse(String(init?.body ?? '{}')) as {
            storeId: string;
            catalogItemId: string;
            quantity: number;
          };
          return {
            cart: { id: `cart-${body.storeId}`, storeId: body.storeId },
            item: {
              id: `line-${body.storeId}`,
              catalogItemId: body.catalogItemId,
              variantId: null,
              quantity: body.quantity,
              unitPrice: '50.00',
            },
          };
        }
        return {};
      }),
    };

    const { getState, controller } = createCartHarness(api);

    // Failure leaves state empty and records cartError
    await expect(
      controller.addItemToCart({ storeId: 'store-a', catalogItemId: 'item-a', name: 'Tea' }),
    ).rejects.toThrow('Network offline');
    expect(getState().cartError).toBe('Network offline');
    expect(getState().cartsByStore['store-a']).toBeUndefined();

    // Retry succeeds
    await controller.addItemToCart({ storeId: 'store-a', catalogItemId: 'item-a', name: 'Tea' });
    expect(getState().cartError).toBeNull();
    expect(getState().cartsByStore['store-a']?.itemCount).toBe(1);

    // Adding from store-b preserves store-a for bundle checkout
    await controller.addItemToCart({ storeId: 'store-b', catalogItemId: 'item-b', name: 'Bread' });
    expect(Object.keys(getState().cartsByStore)).toEqual(['store-a', 'store-b']);

    // Clearing store-a cache after single-store order keeps store-b intact
    controller.clearCachedStoreCart('store-a');
    expect(Object.keys(getState().cartsByStore)).toEqual(['store-b']);
  });
});

describe('Canonical cart concurrency, hydration ordering, and checkout barriers', () => {
  it('1. serializes a delayed POST and concurrent clearStoreCart for the same store without restoring deleted items', async () => {
    const postDeferred = createDeferred<{
      cart: { id: string; storeId: string };
      item: {
        id: string;
        catalogItemId: string;
        variantId: null;
        quantity: number;
        unitPrice: string;
      };
    }>();
    const calls: string[] = [];

    const api: CartApiAdapter = {
      request: vi.fn().mockImplementation(async (path: string, init?: RequestInit) => {
        calls.push(`${init?.method ?? 'GET'} ${path}`);
        if (path === '/cart/items' && init?.method === 'POST') {
          return postDeferred.promise;
        }
        if (path === '/cart/store-a' && init?.method === 'DELETE') {
          return { cleared: true };
        }
        return {};
      }),
    };

    const { getState, controller } = createCartHarness(api);

    const addPromise = controller.addItemToCart({
      storeId: 'store-a',
      storeName: 'Alpha Foods',
      catalogItemId: 'item-1',
      name: 'Dosa',
    });
    const clearPromise = controller.clearStoreCart('store-a');

    await Promise.resolve();
    await Promise.resolve();
    // Clear must wait for delayed POST before sending DELETE
    expect(calls).toEqual(['POST /cart/items']);

    postDeferred.resolve({
      cart: { id: 'cart-a', storeId: 'store-a' },
      item: {
        id: 'line-1',
        catalogItemId: 'item-1',
        variantId: null,
        quantity: 1,
        unitPrice: '90.00',
      },
    });

    await Promise.all([addPromise, clearPromise]);

    expect(calls).toEqual(['POST /cart/items', 'DELETE /cart/store-a']);
    expect(getState().cartsByStore['store-a']).toBeUndefined();
  });

  it('2. serializes two mutations to different items in the same store cleanly', async () => {
    const firstPost = createDeferred<{
      cart: { id: string; storeId: string };
      item: {
        id: string;
        catalogItemId: string;
        variantId: null;
        quantity: number;
        unitPrice: string;
      };
    }>();
    const calls: string[] = [];

    const api: CartApiAdapter = {
      request: vi.fn().mockImplementation(async (path: string, init?: RequestInit) => {
        const body = JSON.parse(String(init?.body ?? '{}')) as {
          catalogItemId: string;
          quantity: number;
        };
        calls.push(`${init?.method} ${path}:${body.catalogItemId}:${body.quantity}`);
        if (body.catalogItemId === 'item-1') {
          return firstPost.promise;
        }
        return {
          cart: { id: 'cart-a', storeId: 'store-a' },
          item: {
            id: 'line-2',
            catalogItemId: 'item-2',
            variantId: null,
            quantity: body.quantity,
            unitPrice: '60.00',
          },
        };
      }),
    };

    const { getState, controller } = createCartHarness(api);

    const p1 = controller.addItemToCart({
      storeId: 'store-a',
      storeName: 'Alpha Foods',
      catalogItemId: 'item-1',
      name: 'Idli',
    });
    const p2 = controller.addItemToCart({
      storeId: 'store-a',
      storeName: 'Alpha Foods',
      catalogItemId: 'item-2',
      name: 'Vada',
    });

    await Promise.resolve();
    await Promise.resolve();
    // Second item must wait for first item's store mutation
    expect(calls).toEqual(['POST /cart/items:item-1:1']);

    firstPost.resolve({
      cart: { id: 'cart-a', storeId: 'store-a' },
      item: {
        id: 'line-1',
        catalogItemId: 'item-1',
        variantId: null,
        quantity: 1,
        unitPrice: '40.00',
      },
    });

    await Promise.all([p1, p2]);

    expect(calls).toEqual(['POST /cart/items:item-1:1', 'POST /cart/items:item-2:1']);
    expect(getState().cartsByStore['store-a']?.items.map((i) => i.catalogItemId)).toEqual([
      'item-1',
      'item-2',
    ]);
    expect(getState().cartsByStore['store-a']?.subtotalPaise).toBe(10000);
  });

  it('3. prevents a stale loadAllCarts started before a successful POST from overwriting newer state', async () => {
    const staleGet = createDeferred<
      Array<{
        cartId: string;
        storeId: string;
        storeName: string;
        items: Array<{
          id: string;
          catalogItemId: string;
          variantId: null;
          quantity: number;
          unitPrice: string;
          itemName: string;
        }>;
      }>
    >();

    const api: CartApiAdapter = {
      request: vi.fn().mockImplementation(async (path: string, init?: RequestInit) => {
        if (path === '/cart/mine') {
          return staleGet.promise;
        }
        if (path === '/cart/items' && init?.method === 'POST') {
          return {
            cart: { id: 'cart-a', storeId: 'store-a' },
            item: {
              id: 'line-1',
              catalogItemId: 'item-1',
              variantId: null,
              quantity: 2,
              unitPrice: '75.00',
            },
          };
        }
        return {};
      }),
    };

    const { getState, controller } = createCartHarness(api);

    const loadPromise = controller.loadAllCarts();
    await controller.addItemToCart({
      storeId: 'store-a',
      storeName: 'Alpha Foods',
      catalogItemId: 'item-1',
      name: 'Dosa',
      delta: 2,
    });

    // Stale GET returns older quantity=1 for store-a and an older store-b cart
    staleGet.resolve([
      {
        cartId: 'cart-a',
        storeId: 'store-a',
        storeName: 'Alpha Foods',
        items: [
          {
            id: 'line-1',
            catalogItemId: 'item-1',
            variantId: null,
            quantity: 1,
            unitPrice: '75.00',
            itemName: 'Dosa',
          },
        ],
      },
      {
        cartId: 'cart-b',
        storeId: 'store-b',
        storeName: 'Beta Mart',
        items: [
          {
            id: 'line-b1',
            catalogItemId: 'item-2',
            variantId: null,
            quantity: 1,
            unitPrice: '20.00',
            itemName: 'Milk',
          },
        ],
      },
    ]);

    await loadPromise;

    // store-a keeps newer qty=2; store-b (unchanged) still hydrates
    expect(getState().cartsByStore['store-a']?.items[0]?.quantity).toBe(2);
    expect(getState().cartsByStore['store-b']?.items[0]?.quantity).toBe(1);
  });

  it('4. prevents a stale empty-cart GET from deleting a cart created by a newer mutation', async () => {
    const staleEmptyGet = createDeferred<{ cart: null; items: [] }>();

    const api: CartApiAdapter = {
      request: vi.fn().mockImplementation(async (path: string, init?: RequestInit) => {
        if (path === '/cart/store-a' && (!init?.method || init.method === 'GET')) {
          return staleEmptyGet.promise;
        }
        if (path === '/cart/items' && init?.method === 'POST') {
          return {
            cart: { id: 'cart-a', storeId: 'store-a' },
            item: {
              id: 'line-1',
              catalogItemId: 'item-1',
              variantId: null,
              quantity: 1,
              unitPrice: '120.00',
            },
          };
        }
        return {};
      }),
    };

    const { getState, controller } = createCartHarness(api);

    const loadPromise = controller.loadStoreCart('store-a', 'Alpha Foods');
    await controller.addItemToCart({
      storeId: 'store-a',
      storeName: 'Alpha Foods',
      catalogItemId: 'item-1',
      name: 'Paneer',
    });

    staleEmptyGet.resolve({ cart: null, items: [] });
    await loadPromise;

    expect(getState().cartsByStore['store-a']?.items).toHaveLength(1);
    expect(getState().cartsByStore['store-a']?.subtotalPaise).toBe(12000);
  });

  it('5. keeps cartLoading true until all concurrent loadAllCarts and loadStoreCart calls settle', async () => {
    const allDeferred = createDeferred<unknown[]>();
    const storeDeferred = createDeferred<{ cart: null; items: [] }>();

    const api: CartApiAdapter = {
      request: vi.fn().mockImplementation(async (path: string) => {
        if (path === '/cart/mine') return allDeferred.promise;
        if (path === '/cart/store-a') return storeDeferred.promise;
        return {};
      }),
    };

    const { getState, controller } = createCartHarness(api);

    const pAll = controller.loadAllCarts();
    const pStore = controller.loadStoreCart('store-a');
    expect(getState().cartLoading).toBe(true);

    storeDeferred.resolve({ cart: null, items: [] });
    await pStore;
    // loadAllCarts is still active
    expect(getState().cartLoading).toBe(true);

    allDeferred.resolve([]);
    await pAll;
    expect(getState().cartLoading).toBe(false);
  });

  it('6. flushes pending cart mutations before checkout order submission and retains cart on order failure', async () => {
    const delayedAdd = createDeferred<{
      cart: { id: string; storeId: string };
      item: {
        id: string;
        catalogItemId: string;
        variantId: null;
        quantity: number;
        unitPrice: string;
      };
    }>();
    const staleGet = createDeferred<unknown[]>();
    const calls: string[] = [];

    const api: CartApiAdapter = {
      request: vi.fn().mockImplementation(async (path: string, init?: RequestInit) => {
        calls.push(`${init?.method ?? 'GET'} ${path}`);
        if (path === '/cart/mine') return staleGet.promise;
        if (path === '/cart/items') return delayedAdd.promise;
        return {};
      }),
    };

    const { getState, controller } = createCartHarness(api);

    const staleLoad = controller.loadAllCarts();
    const pendingAdd = controller.addItemToCart({
      storeId: 'store-a',
      storeName: 'Alpha Foods',
      catalogItemId: 'item-1',
      name: 'Biryani',
    });

    // Failed order retains cart
    const failedOrder = controller.runWithStoreOrderLock(['store-a'], async () => {
      calls.push('POST /orders (fail)');
      throw new Error('Payment declined');
    });

    await Promise.resolve();
    await Promise.resolve();
    // Order must not start until pendingAdd finishes
    expect(calls).toEqual(['GET /cart/mine', 'POST /cart/items']);

    delayedAdd.resolve({
      cart: { id: 'cart-a', storeId: 'store-a' },
      item: {
        id: 'line-1',
        catalogItemId: 'item-1',
        variantId: null,
        quantity: 1,
        unitPrice: '200.00',
      },
    });

    await pendingAdd;
    await expect(failedOrder).rejects.toThrow('Payment declined');
    expect(calls).toEqual(['GET /cart/mine', 'POST /cart/items', 'POST /orders (fail)']);
    expect(getState().cartsByStore['store-a']?.items).toHaveLength(1);

    // Successful order clears cached store cart and blocks stale GET from repopulating
    await controller.runWithStoreOrderLock(['store-a'], async () => {
      calls.push('POST /orders (ok)');
      controller.clearCachedStoreCart('store-a');
    });
    expect(getState().cartsByStore['store-a']).toBeUndefined();

    staleGet.resolve([
      {
        cartId: 'cart-a',
        storeId: 'store-a',
        storeName: 'Alpha Foods',
        items: [
          {
            id: 'line-1',
            catalogItemId: 'item-1',
            variantId: null,
            quantity: 1,
            unitPrice: '200.00',
            itemName: 'Biryani',
          },
        ],
      },
    ]);
    await staleLoad;
    expect(getState().cartsByStore['store-a']).toBeUndefined();
  });

  it('7. preserves last confirmed cart when subsequent mutation or hydration fails', async () => {
    let mode: 'ok' | 'fail-mutation' | 'fail-load' = 'ok';
    const api: CartApiAdapter = {
      request: vi.fn().mockImplementation(async (path: string, init?: RequestInit) => {
        if (mode === 'fail-mutation' && path === '/cart/items/line-1' && init?.method === 'PATCH') {
          throw new Error('Server 500');
        }
        if (mode === 'fail-load' && path === '/cart/mine') {
          throw new Error('Timeout');
        }
        if (path === '/cart/items' && init?.method === 'POST') {
          return {
            cart: { id: 'cart-a', storeId: 'store-a' },
            item: {
              id: 'line-1',
              catalogItemId: 'item-1',
              variantId: null,
              quantity: 1,
              unitPrice: '50.00',
            },
          };
        }
        return {};
      }),
    };

    const { getState, controller } = createCartHarness(api);
    await controller.addItemToCart({
      storeId: 'store-a',
      storeName: 'Alpha Foods',
      catalogItemId: 'item-1',
      name: 'Tea',
    });

    mode = 'fail-mutation';
    await expect(
      controller.updateLineQuantity({ storeId: 'store-a', lineItemId: 'line-1', quantity: 5 }),
    ).rejects.toThrow('Server 500');
    expect(getState().cartError).toBe('Server 500');
    expect(getState().cartsByStore['store-a']?.items[0]?.quantity).toBe(1);

    mode = 'fail-load';
    await expect(controller.loadAllCarts()).rejects.toThrow('Timeout');
    expect(getState().cartError).toBe('Timeout');
    expect(getState().cartLoading).toBe(false);
    expect(getState().cartsByStore['store-a']?.items[0]?.quantity).toBe(1);
  });
});
