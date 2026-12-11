import * as paymentsModule from '@org/payments';
import { UnsupportedPaymentProviderError } from '@org/payments';
import { ApiClientError, createApiClient } from '../libs/api-client/src/index';
import { createHmac } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import * as database from '@org/database';
import * as envModule from '@org/env';
import {
  BadRequestException,
  ForbiddenException,
  ParseUUIDPipe,
  UnauthorizedException,
} from '@nestjs/common';
import {
  addProductImageSchema,
  createCatalogCategorySchema,
  createMenuSchema,
  createOfferSchema,
  createOrderSchema,
  createProductVariantSchema,
  createPromotionSchema,
  createRefundSchema,
  createReviewSchema,
  paymentWebhookSchema,
  updateCartItemSchema,
  updateCatalogItemSchema,
} from '@org/validation';
import {
  assertOfferRedemptionLimits,
  buildValidatedOrderLineItems,
  isUniqueViolation,
  loadBundleReplayResult,
  OrdersController,
  PaymentsWebhookController,
  releaseReservedStock,
  reserveStockSequentially,
  scopeIdempotencyKey,
  validateStoreForOrder,
} from '../apps/api/src/orders/orders.controller';
import { fetchUnreadNotificationSummary } from '../apps/api/src/notifications/notifications.controller';

describe('Commerce validation schemas', () => {
  it('validates cart item update', () => {
    expect(updateCartItemSchema.parse({ quantity: 3, notes: 'No onions' })).toEqual({
      quantity: 3,
      notes: 'No onions',
    });
    expect(() => updateCartItemSchema.parse({ quantity: 0 })).toThrow();
  });

  it('rejects invalid-enum checkout payloads (orderType delivery / paymentMethod upi)', () => {
    const validBase = {
      storeId: '550e8400-e29b-41d4-a716-446655440000',
      addressId: '550e8400-e29b-41d4-a716-446655440001',
      idempotencyKey: 'checkout-key-123456',
    };
    expect(() =>
      createOrderSchema.parse({ ...validBase, orderType: 'delivery', paymentMethod: 'online' }),
    ).toThrow();
    expect(() =>
      createOrderSchema.parse({ ...validBase, orderType: 'food', paymentMethod: 'upi' }),
    ).toThrow();
    expect(
      createOrderSchema.parse({ ...validBase, orderType: 'food', paymentMethod: 'online' })
        .paymentMethod,
    ).toBe('online');
  });

  it('validates refund creation', () => {
    expect(createRefundSchema.parse({ amount: 150, reason: 'Item missing' })).toEqual({
      amount: 150,
      reason: 'Item missing',
    });
    expect(() => createRefundSchema.parse({ amount: -10, reason: 'Bad' })).toThrow();
  });

  it('validates payment webhook payload', () => {
    const parsed = paymentWebhookSchema.parse({
      event: 'payment.captured',
      providerTransactionId: 'pay_12345',
      status: 'captured',
      amount: 499,
    });
    expect(parsed.status).toBe('captured');
  });

  it('validates customer review payload', () => {
    expect(createReviewSchema.parse({ rating: 5, comment: 'Great food!' })).toEqual({
      rating: 5,
      comment: 'Great food!',
    });
    expect(() => createReviewSchema.parse({ rating: 6 })).toThrow();
  });

  it('validates catalog category, item update, variant, image, menu, offer, and promotion', () => {
    const storeId = '11111111-1111-4111-8111-111111111111';
    const itemId = '22222222-2222-4222-8111-222222222222';

    expect(createCatalogCategorySchema.parse({ storeId, name: 'Beverages' }).categoryType).toBe(
      'general',
    );
    expect(updateCatalogItemSchema.parse({ basePrice: 120, isAvailable: false }).isAvailable).toBe(
      false,
    );
    expect(createProductVariantSchema.parse({ name: 'Large', price: 249 }).isAvailable).toBe(true);
    expect(
      addProductImageSchema.parse({ url: 'https://example.com/img.png', sortOrder: 1 }).sortOrder,
    ).toBe(1);
    expect(
      createMenuSchema.parse({ storeId, name: 'Lunch', items: [{ catalogItemId: itemId }] }).items
        ?.length,
    ).toBe(1);
    expect(
      createOfferSchema.parse({
        storeId,
        title: '10% Off',
        code: 'SAVE10',
        discountType: 'percentage',
        discountValue: 10,
        startsAt: '2026-01-01T00:00:00.000Z',
        endsAt: '2026-12-31T23:59:59.000Z',
      }).code,
    ).toBe('SAVE10');
    expect(
      createPromotionSchema.parse({
        storeId,
        headline: 'Weekend Special',
        body: 'Free delivery on orders above 299',
      }).isActive,
    ).toBe(true);
  });
});

describe('PaymentsWebhookController', () => {
  it('rejects missing or invalid webhook signature with UnauthorizedException', async () => {
    process.env.DATABASE_URL ??= 'postgres://postgres:postgres@localhost:5432/allgo';
    process.env.BETTER_AUTH_SECRET ??= 'test-secret-at-least-32-characters-long';
    process.env.BETTER_AUTH_URL ??= 'http://localhost:3000';
    const controller = new PaymentsWebhookController();
    await expect(
      controller.handleWebhook(
        'razorpay',
        undefined,
        {},
        {
          event: 'payment.captured',
          providerTransactionId: 'tx_1',
          status: 'captured',
        },
      ),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('rejects unsupported payment provider and missing secret outside test mode', async () => {
    const controller = new PaymentsWebhookController();
    const body = {
      event: 'payment.captured',
      providerTransactionId: 'tx_wrong_provider',
      status: 'captured' as const,
    };
    const raw = JSON.stringify(body);
    const sig = createHmac('sha256', 'whsec_test_secret_123').update(raw).digest('hex');

    const envSpy = vi.spyOn(envModule, 'getServerEnv').mockReturnValue({
      NODE_ENV: 'test',
      PAYMENT_PROVIDER: 'mock',
      PAYMENT_WEBHOOK_SECRET: 'whsec_test_secret_123',
    } as never);

    try {
      await expect(
        controller.handleWebhook('razorpay', sig, { rawBody: Buffer.from(raw) }, body),
      ).rejects.toThrow(BadRequestException);

      envSpy.mockReturnValue({
        NODE_ENV: 'development',
        PAYMENT_PROVIDER: 'mock',
        PAYMENT_WEBHOOK_SECRET: '',
      } as never);

      await expect(
        controller.handleWebhook('mock', sig, { rawBody: Buffer.from(raw) }, body),
      ).rejects.toThrow(UnauthorizedException);
    } finally {
      envSpy.mockRestore();
    }
  });

  it('deduplicates replayed webhook by providerTransactionId before touching the order', async () => {
    const envSpy = vi.spyOn(envModule, 'getServerEnv').mockReturnValue({
      NODE_ENV: 'test',
      PAYMENT_PROVIDER: 'mock',
      PAYMENT_WEBHOOK_SECRET: 'whsec_replay_secret',
    } as never);

    const updateSpy = vi.fn();
    const fakeTx = {
      select: () => ({
        from: () => ({
          where: () => ({
            limit: async () => [{ id: 'existing-tx-1' }],
          }),
        }),
      }),
      update: updateSpy,
    };
    const dbSpy = vi.spyOn(database, 'getDb').mockReturnValue({
      transaction: async (cb: (tx: typeof fakeTx) => Promise<unknown>) => cb(fakeTx),
    } as never);

    try {
      const controller = new PaymentsWebhookController();
      const body = {
        event: 'payment.captured',
        providerTransactionId: 'tx_replayed_1',
        orderId: '00000000-0000-0000-0000-000000000001',
        amount: 250,
        status: 'captured' as const,
      };
      const raw = JSON.stringify(body);
      const sig = createHmac('sha256', 'whsec_replay_secret').update(raw).digest('hex');

      const res = await controller.handleWebhook('mock', sig, { rawBody: Buffer.from(raw) }, body);
      expect(res).toEqual({ received: true, deduplicated: true });
      expect(updateSpy).not.toHaveBeenCalled();
    } finally {
      dbSpy.mockRestore();
      envSpy.mockRestore();
    }
  });
});

describe('Atomic stock reservation', () => {
  type StockRow = {
    id: string;
    catalogItemId: string;
    quantityOnHand: number;
    reservedQuantity: number;
  };

  function createInventoryMockDb(rows: StockRow[]) {
    let updateIdx = 0;
    const requestedQtys: number[] = [];

    return {
      rows,
      update: () => ({
        set: (values: Record<string, unknown>) => ({
          where: () => {
            // Capture release vs reserve by checking whether the returning() chain is called
            const idx = updateIdx++;
            const qtyMatch = requestedQtys[idx];
            const execRelease = async () => {
              // Release decrements reservedQuantity for the last reserved item
              const target = rows.find((r) => r.reservedQuantity > 0);
              if (target) {
                target.reservedQuantity = Math.max(0, target.reservedQuantity - 1);
              }
            };
            const chain = {
              returning: async () => {
                // Find the item being reserved in order of calls
                const row = rows[idx % rows.length];
                const qty = qtyMatch ?? 1;
                if (row && row.quantityOnHand - row.reservedQuantity >= qty) {
                  row.reservedQuantity += qty;
                  return [row];
                }
                return [];
              },
              then: (resolve: (val: void) => void) => execRelease().then(resolve),
            };
            void values;
            return chain;
          },
        }),
      }),
      select: () => ({
        from: () => ({
          where: () => ({
            limit: async () => (rows.length > 0 ? [{ id: rows[0].id }] : []),
          }),
        }),
      }),
    };
  }

  it('releases earlier reserved items when a subsequent item has insufficient stock', async () => {
    const stock: StockRow[] = [
      { id: 'inv-1', catalogItemId: 'item-1', quantityOnHand: 5, reservedQuantity: 0 },
      { id: 'inv-2', catalogItemId: 'item-2', quantityOnHand: 0, reservedQuantity: 0 },
    ];
    const mockDb = createInventoryMockDb(stock);

    await expect(
      reserveStockSequentially(mockDb as never, [
        { catalogItemId: 'item-1', quantity: 1, itemName: 'Burger' },
        { catalogItemId: 'item-2', quantity: 1, itemName: 'Fries' },
      ]),
    ).rejects.toThrow(BadRequestException);

    expect(stock[0].reservedQuantity).toBe(0);
    expect(stock[1].reservedQuantity).toBe(0);
  });

  it('prevents concurrent oversell on limited stock', async () => {
    const stock: StockRow[] = [
      { id: 'inv-1', catalogItemId: 'item-1', quantityOnHand: 1, reservedQuantity: 0 },
    ];
    const mockDb = createInventoryMockDb(stock);

    const results = await Promise.allSettled([
      reserveStockSequentially(mockDb as never, [
        { catalogItemId: 'item-1', quantity: 1, itemName: 'Limited Burger' },
      ]),
      reserveStockSequentially(mockDb as never, [
        { catalogItemId: 'item-1', quantity: 1, itemName: 'Limited Burger' },
      ]),
    ]);

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(stock[0].reservedQuantity).toBe(1);

    // Releasing restores availability
    if (fulfilled[0].status === 'fulfilled') {
      await releaseReservedStock(mockDb as never, fulfilled[0].value);
    }
    expect(stock[0].reservedQuantity).toBe(0);
  });
});

describe('Order-time store, item, and variant validation', () => {
  const approvedOpenStore = {
    name: 'Fresh Mart',
    isOpen: true,
    verificationStatus: 'approved',
    serviceRadiusKm: 5,
  };
  const storeLoc = { latitude: 12.9716, longitude: 77.5946 };

  it('rejects unapproved, closed, and out-of-radius stores', () => {
    expect(() =>
      validateStoreForOrder(
        { ...approvedOpenStore, verificationStatus: 'pending' },
        storeLoc,
        storeLoc,
      ),
    ).toThrow(BadRequestException);

    expect(() =>
      validateStoreForOrder({ ...approvedOpenStore, isOpen: false }, storeLoc, storeLoc),
    ).toThrow(BadRequestException);

    // ~15 km away > 5 km radius
    expect(() =>
      validateStoreForOrder(approvedOpenStore, storeLoc, { latitude: 13.1, longitude: 77.5946 }),
    ).toThrow(BadRequestException);

    expect(validateStoreForOrder(approvedOpenStore, storeLoc, storeLoc)).toBe(0);
  });

  it('rejects wrong-store items, unavailable items, invalid variants, and uses variant price', () => {
    const baseLine = {
      id: 'ci-1',
      catalogItemId: 'item-1',
      variantId: null as string | null,
      quantity: 2,
      itemName: 'Masala Dosa',
      basePrice: '100.00',
      itemStoreId: 'store-1',
      itemIsAvailable: true,
      variantCatalogItemId: null as string | null,
      variantPrice: null as string | null,
      variantIsAvailable: null as boolean | null,
    };

    expect(() =>
      buildValidatedOrderLineItems('store-1', [{ ...baseLine, itemStoreId: 'other-store' }]),
    ).toThrow(BadRequestException);

    expect(() =>
      buildValidatedOrderLineItems('store-1', [{ ...baseLine, itemIsAvailable: false }]),
    ).toThrow(BadRequestException);

    expect(() =>
      buildValidatedOrderLineItems('store-1', [
        {
          ...baseLine,
          variantId: 'var-1',
          variantCatalogItemId: 'other-item',
          variantPrice: '150.00',
          variantIsAvailable: true,
        },
      ]),
    ).toThrow(BadRequestException);

    const valid = buildValidatedOrderLineItems('store-1', [
      {
        ...baseLine,
        variantId: 'var-1',
        variantCatalogItemId: 'item-1',
        variantPrice: '149.50',
        variantIsAvailable: true,
      },
    ]);
    expect(valid.subtotal).toBe(299);
    expect(valid.lineItems[0].unitPrice).toBe(149.5);
  });
});

describe('Order and bundle idempotency helpers', () => {
  it('scopes idempotency keys per customer and detects 23505 unique violations', () => {
    expect(scopeIdempotencyKey('cust-a', 'key-1')).toBe('cust-a:key-1');
    expect(scopeIdempotencyKey('cust-b', 'key-1')).toBe('cust-b:key-1');
    expect(scopeIdempotencyKey('cust-a', 'key-1')).not.toBe(scopeIdempotencyKey('cust-b', 'key-1'));

    expect(isUniqueViolation({ code: '23505' })).toBe(true);
    expect(isUniqueViolation({ cause: { code: '23505' } })).toBe(true);
    expect(isUniqueViolation({ code: '22P02' })).toBe(false);
    expect(isUniqueViolation(null)).toBe(false);
  });

  it('returns { bundle, orders, deliveryJob } on bundle idempotency replay', async () => {
    const fakeBundle = { id: 'bnd-1', bundleNumber: 'BND-1' };
    const fakeOrders = [{ id: 'ord-1', bundleId: 'bnd-1' }];
    const fakeJob = { id: 'job-1', bundleId: 'bnd-1' };

    let selectCount = 0;
    const mockDb = {
      select: () => ({
        from: () => ({
          where: () => {
            if (selectCount++ === 0) {
              return Promise.resolve(fakeOrders);
            }
            return {
              limit: async () => [fakeJob],
            };
          },
        }),
      }),
    };

    const replay = await loadBundleReplayResult(mockDb as never, fakeBundle as never);
    expect(replay).toEqual({
      bundle: fakeBundle,
      orders: fakeOrders,
      deliveryJob: fakeJob,
    });
  });
});

describe('Customer order cancellation (POST orders/:orderId/cancel)', () => {
  const customerIdentity = {
    userId: 'user-1',
    customerProfile: { id: 'cust-1' },
  } as never;

  it('rejects cancellation when order is already delivered', async () => {
    const dbSpy = vi.spyOn(database, 'getDb').mockReturnValue({
      select: () => ({
        from: () => ({
          where: () => ({
            limit: async () => [
              {
                id: 'ord-1',
                customerId: 'cust-1',
                status: 'delivered',
                paymentStatus: 'captured',
                totalAmount: '150.00',
              },
            ],
          }),
        }),
      }),
    } as never);

    try {
      const controller = new OrdersController({ notifyOrderParties: vi.fn() } as never);
      await expect(
        controller.cancelCustomerOrder(customerIdentity, 'ord-1', { reason: 'Too late' }),
      ).rejects.toThrow(BadRequestException);
    } finally {
      dbSpy.mockRestore();
    }
  });

  it('cancels confirmed paid order, restocks inventory, creates refund, and notifies merchant', async () => {
    const insertedRefunds: unknown[] = [];
    const notifyOrderParties = vi.fn().mockResolvedValue(undefined);

    const fakeTx = {
      update: () => ({
        set: () => ({
          where: () => ({
            returning: async () => [
              {
                id: 'ord-1',
                orderNumber: 'ORD-1001',
                customerId: 'cust-1',
                status: 'cancelled',
                paymentStatus: 'captured',
                totalAmount: '200.00',
              },
            ],
          }),
        }),
      }),
      select: () => ({
        from: () => ({
          where: () => {
            // Supports both .where(...) -> array and .where(...).limit(1)
            const arr = [{ catalogItemId: 'item-1', quantity: 2, amount: '0.00', status: 'void' }];
            return Object.assign(Promise.resolve([]), {
              limit: async () => [arr[0]],
            });
          },
        }),
      }),
      insert: (table: unknown) => ({
        values: (vals: unknown) => {
          insertedRefunds.push({ table, vals });
          return {
            returning: async () => [{ id: 'ref-1', ...(vals as Record<string, unknown>) }],
          };
        },
      }),
      delete: () => ({
        where: async () => [],
      }),
    };

    const dbSpy = vi.spyOn(database, 'getDb').mockReturnValue({
      select: () => ({
        from: () => ({
          where: () => ({
            limit: async () => [
              {
                id: 'ord-1',
                orderNumber: 'ORD-1001',
                customerId: 'cust-1',
                status: 'confirmed',
                paymentStatus: 'captured',
                totalAmount: '200.00',
              },
            ],
          }),
        }),
      }),
      transaction: async (cb: (tx: typeof fakeTx) => Promise<unknown>) => cb(fakeTx),
    } as never);

    try {
      const controller = new OrdersController({ notifyOrderParties } as never);
      const res = await controller.cancelCustomerOrder(customerIdentity, 'ord-1', {
        reason: 'Changed mind',
      });
      expect(res.status).toBe('cancelled');
      expect(insertedRefunds.length).toBeGreaterThanOrEqual(2);
      expect(notifyOrderParties).toHaveBeenCalledTimes(1);
    } finally {
      dbSpy.mockRestore();
    }
  });
});

describe('Refund cap inside transaction (POST orders/:orderId/refund)', () => {
  it('caps cumulative refunds at order total and rejects double refund', async () => {
    const merchantIdentity = {
      userId: 'merch-user-1',
      merchantMemberships: [
        {
          merchantAccountId: 'merch-1',
          storeId: 'store-1',
          role: 'business_owner',
          status: 'active',
          permissions: ['orders:refund'],
          verificationStatus: 'approved',
        },
      ],
    } as never;

    const priorRefunds: Array<{ amount: string; status: string }> = [
      { amount: '150.00', status: 'processed' },
    ];

    const fakeTx = {
      select: () => ({
        from: () => ({
          where: () =>
            Object.assign(Promise.resolve(priorRefunds), {
              limit: async () => [{ id: 'pay-1', provider: 'mock' }],
            }),
        }),
      }),
      insert: () => ({
        values: (vals: Record<string, unknown>) => {
          priorRefunds.push({ amount: String(vals.amount), status: 'processed' });
          return {
            returning: async () => [{ id: 'ref-2', ...vals }],
          };
        },
      }),
      update: () => ({
        set: () => ({
          where: async () => undefined,
        }),
      }),
    };

    const dbSpy = vi.spyOn(database, 'getDb').mockReturnValue({
      select: () => ({
        from: () => ({
          where: () => ({
            limit: async () => [
              {
                id: 'ord-1',
                merchantAccountId: 'merch-1',
                storeId: 'store-1',
                paymentStatus: 'captured',
                totalAmount: '200.00',
              },
            ],
          }),
        }),
      }),
      transaction: async (cb: (tx: typeof fakeTx) => Promise<unknown>) => cb(fakeTx),
    } as never);

    try {
      const controller = new OrdersController({ notifyOrderParties: vi.fn() } as never);
      // Trying to refund 100 when 150 of 200 is already refunded must fail
      await expect(
        controller.refundOrder(merchantIdentity, 'ord-1', {
          amount: 100,
          reason: 'Over-refund attempt',
        }),
      ).rejects.toThrow(BadRequestException);

      // Refunding the remaining 50 succeeds
      const ok = await controller.refundOrder(merchantIdentity, 'ord-1', {
        amount: 50,
        reason: 'Remaining balance',
      });
      expect(ok.amount).toBe('50.00');

      // Any further refund fails
      await expect(
        controller.refundOrder(merchantIdentity, 'ord-1', {
          amount: 1,
          reason: 'Double refund',
        }),
      ).rejects.toThrow(BadRequestException);
    } finally {
      dbSpy.mockRestore();
    }
  });
});

describe('Offer redemption limits and bundle rejection', () => {
  it('enforces maxRedemptions and maxRedemptionsPerCustomer', async () => {
    let queryIdx = 0;
    const mockDb = {
      select: () => ({
        from: () => ({
          where: async () => {
            return queryIdx++ === 0 ? [{ id: 'r1' }, { id: 'r2' }] : [{ id: 'r1' }];
          },
        }),
      }),
    };

    await expect(
      assertOfferRedemptionLimits(
        mockDb as never,
        { id: 'off-1', maxRedemptions: 2, maxRedemptionsPerCustomer: 1 },
        'cust-1',
      ),
    ).rejects.toThrow(BadRequestException);

    queryIdx = 0;
    await expect(
      assertOfferRedemptionLimits(
        mockDb as never,
        { id: 'off-1', maxRedemptions: 5, maxRedemptionsPerCustomer: 1 },
        'cust-1',
      ),
    ).rejects.toThrow(BadRequestException);

    queryIdx = 0;
    await expect(
      assertOfferRedemptionLimits(
        mockDb as never,
        { id: 'off-1', maxRedemptions: 5, maxRedemptionsPerCustomer: 2 },
        'cust-1',
      ),
    ).resolves.toBeUndefined();
  });

  it('explicitly rejects offerCode on bundled orders', async () => {
    const controller = new OrdersController({ notifyBundleParties: vi.fn() } as never);
    await expect(
      controller.createBundledOrder({ userId: 'u1', customerProfile: { id: 'cust-1' } } as never, {
        stores: [
          { storeId: '00000000-0000-0000-0000-000000000001', orderType: 'food' },
          { storeId: '00000000-0000-0000-0000-000000000002', orderType: 'grocery' },
        ],
        addressId: '00000000-0000-0000-0000-000000000003',
        paymentMethod: 'online',
        offerCode: 'SAVE10',
        idempotencyKey: 'bnd-key-123456',
      }),
    ).rejects.toThrow(BadRequestException);
  });
});

describe('Order reviews (POST orders/:orderId/review)', () => {
  const customerIdentity = {
    userId: 'user-1',
    customerProfile: { id: 'cust-1' },
  } as never;

  it('rejects review for non-delivered order and duplicate review on unique violation', async () => {
    let orderStatus = 'preparing';
    const dbSpy = vi.spyOn(database, 'getDb').mockReturnValue({
      select: () => ({
        from: () => ({
          where: () => ({
            limit: async () => [
              {
                id: 'ord-1',
                customerId: 'cust-1',
                storeId: 'store-1',
                status: orderStatus,
              },
            ],
          }),
        }),
      }),
      insert: () => ({
        values: () => ({
          returning: async () => {
            throw Object.assign(new Error('duplicate key'), { code: '23505' });
          },
        }),
      }),
      transaction: async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          insert: () => ({
            values: () => ({
              returning: async () => {
                throw Object.assign(new Error('duplicate key'), { code: '23505' });
              },
            }),
          }),
        }),
    } as never);

    try {
      const controller = new OrdersController({ notifyOrderParties: vi.fn() } as never);
      await expect(
        controller.reviewOrder(customerIdentity, 'ord-1', { rating: 5, comment: 'Great' }),
      ).rejects.toThrow(BadRequestException);

      orderStatus = 'delivered';
      await expect(
        controller.reviewOrder(customerIdentity, 'ord-1', { rating: 5, comment: 'Duplicate' }),
      ).rejects.toThrow(BadRequestException);
    } finally {
      dbSpy.mockRestore();
    }
  });
});

describe('Parcel delivery endpoints', () => {
  const customerIdentity = {
    userId: 'user-1',
    customerProfile: { id: 'cust-1' },
  } as never;

  it('caps parcel distance at 50 km on estimate and request', async () => {
    const controller = new OrdersController({
      notifyUser: vi.fn(),
      broadcastToOnlinePartners: vi.fn(),
    } as never);

    // Bengaluru to Mumbai (~840 km)
    await expect(
      controller.estimateParcel({
        pickupLatitude: 12.9716,
        pickupLongitude: 77.5946,
        dropoffLatitude: 19.076,
        dropoffLongitude: 72.8777,
        packageSize: 'small',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('charges customer, stores recipient in own columns, and enforces ownership/cancel state', async () => {
    const envSpy = vi.spyOn(envModule, 'getServerEnv').mockReturnValue({
      PAYMENT_PROVIDER: 'mock',
    } as never);

    const insertedRows: unknown[] = [];
    const fakeTx = {
      insert: () => ({
        values: (vals: unknown) => {
          insertedRows.push(vals);
          return {
            returning: async () => [
              {
                id: 'parcel-1',
                customerId: 'cust-1',
                status: 'pending_assignment',
                feeAmount: '75.00',
                paymentStatus: 'captured',
                recipientName: 'Priya',
                recipientPhone: '9876543210',
                currency: 'INR',
              },
            ],
          };
        },
      }),
    };

    const dbSpy = vi.spyOn(database, 'getDb').mockReturnValue({
      select: () => ({
        from: () => ({
          where: () => ({
            limit: async () => [],
          }),
        }),
      }),
      transaction: async (cb: (tx: typeof fakeTx) => Promise<unknown>) => cb(fakeTx),
    } as never);

    try {
      const controller = new OrdersController({
        notifyUser: vi.fn().mockResolvedValue(undefined),
        broadcastToOnlinePartners: vi.fn().mockResolvedValue(undefined),
      } as never);

      const res = await controller.requestParcelDelivery(customerIdentity, {
        pickupLatitude: 12.9716,
        pickupLongitude: 77.5946,
        dropoffLatitude: 12.98,
        dropoffLongitude: 77.6,
        packageSize: 'small',
        pickupAddress: 'MG Road',
        dropoffAddress: 'Indiranagar',
        recipientName: 'Priya',
        recipientPhone: '9876543210',
        paymentMethod: 'online',
        idempotencyKey: 'parcel-key-123456',
      });

      expect(res.deliveryJob.customerId).toBe('cust-1');
      expect(res.deliveryJob.paymentStatus).toBe('captured');
      const stopsArg = insertedRows[1] as Array<{ addressLabel: string }>;
      expect(stopsArg[1].addressLabel).toBe('Parcel Dropoff: Indiranagar');
      expect(stopsArg[1].addressLabel).not.toContain('9876543210');

      // Test ownership check on getParcelById
      dbSpy.mockReturnValue({
        select: () => ({
          from: () => ({
            where: () => ({
              limit: async () => [
                { id: 'parcel-1', customerId: 'other-cust', status: 'picked_up' },
              ],
            }),
          }),
        }),
      } as never);

      await expect(controller.getParcelById(customerIdentity, 'parcel-1')).rejects.toThrow(
        ForbiddenException,
      );

      // Test cancel state guard when picked_up
      dbSpy.mockReturnValue({
        select: () => ({
          from: () => ({
            where: () => ({
              limit: async () => [{ id: 'parcel-1', customerId: 'cust-1', status: 'picked_up' }],
            }),
          }),
        }),
      } as never);

      await expect(controller.cancelParcel(customerIdentity, 'parcel-1')).rejects.toThrow(
        BadRequestException,
      );
    } finally {
      dbSpy.mockRestore();
      envSpy.mockRestore();
    }
  });
});

describe('Post-commit notification isolation', () => {
  it('does not throw when realtime notification fails after a committed cancellation', async () => {
    const fakeTx = {
      update: () => ({
        set: () => ({
          where: () => ({
            returning: async () => [
              {
                id: 'ord-1',
                orderNumber: 'ORD-1001',
                customerId: 'cust-1',
                status: 'cancelled',
                paymentStatus: 'pending',
                totalAmount: '100.00',
              },
            ],
          }),
        }),
      }),
      select: () => ({
        from: () => ({
          where: () => Object.assign(Promise.resolve([]), { limit: async () => [] }),
        }),
      }),
      insert: () => ({
        values: async () => undefined,
      }),
      delete: () => ({
        where: async () => [],
      }),
    };

    const dbSpy = vi.spyOn(database, 'getDb').mockReturnValue({
      select: () => ({
        from: () => ({
          where: () => ({
            limit: async () => [
              {
                id: 'ord-1',
                orderNumber: 'ORD-1001',
                customerId: 'cust-1',
                status: 'confirmed',
                paymentStatus: 'pending',
                totalAmount: '100.00',
              },
            ],
          }),
        }),
      }),
      transaction: async (cb: (tx: typeof fakeTx) => Promise<unknown>) => cb(fakeTx),
    } as never);

    try {
      const controller = new OrdersController({
        notifyOrderParties: vi.fn().mockRejectedValue(new Error('Redis down')),
      } as never);
      const res = await controller.cancelCustomerOrder(
        { userId: 'user-1', customerProfile: { id: 'cust-1' } } as never,
        'ord-1',
        {},
      );
      expect(res.status).toBe('cancelled');
    } finally {
      dbSpy.mockRestore();
    }
  });

  it('ParseUUIDPipe rejects invalid UUID route parameters with BadRequestException', async () => {
    const pipe = new ParseUUIDPipe();
    await expect(pipe.transform('not-a-uuid', { type: 'param', data: 'id' })).rejects.toThrow(
      BadRequestException,
    );
    const validUuid = '550e8400-e29b-41d4-a716-446655440000';
    await expect(pipe.transform(validUuid, { type: 'param', data: 'id' })).resolves.toBe(validUuid);
  });

  it('fetchUnreadNotificationSummary returns real unreadCount beyond 10-item slice', async () => {
    const tenItems = Array.from({ length: 10 }, (_, i) => ({ id: `n-${i}` }));
    const mockDb = {
      select: (fields?: Record<string, unknown>) => ({
        from: () => ({
          where: () => {
            if (fields && 'total' in fields) {
              return Promise.resolve([{ total: 27 }]);
            }
            return {
              orderBy: () => ({
                limit: async () => tenItems,
              }),
            };
          },
        }),
      }),
    };

    const summary = await fetchUnreadNotificationSummary(mockDb as never, 'user-1');
    expect(summary.items).toHaveLength(10);
    expect(summary.unreadCount).toBe(27);
  });

  it('ApiClient handles non-JSON error responses and request timeouts cleanly', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response('<html>Bad Gateway</html>', { status: 502, statusText: 'Bad Gateway' }),
      )
      .mockImplementationOnce((_url, init) => {
        return new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('Aborted', 'AbortError'));
          });
        });
      });

    try {
      const client = createApiClient({
        baseUrl: 'https://api.example.com',
        appId: 'customer',
        timeoutMs: 25,
      });

      await expect(client.get('/health')).rejects.toMatchObject({
        name: 'ApiClientError',
        code: 'HTTP_ERROR',
        statusCode: 502,
      });

      await expect(client.get('/slow')).rejects.toThrow(ApiClientError);
    } finally {
      fetchSpy.mockRestore();
    }
  });
});

function makeOrderDbMock(opts: {
  onReserveUpdate?: () => void;
  onReleaseUpdate?: () => void;
  onCartDelete?: () => void;
  onCommitOrder?: (vals: unknown) => void;
  onOrderUpdate?: (vals: unknown) => void;
  txFail?: Error;
}) {
  let selectCall = 0;
  let txUpdateCall = 0;
  let txSelectCall = 0;
  const selectResults = [
    [], // existingOrder idempotency check
    [
      {
        id: 'store-1',
        merchantAccountId: 'merch-1',
        name: 'Alpha Foods',
        isOpen: true,
        verificationStatus: 'approved',
        serviceRadiusKm: 10,
      },
    ],
    [{ storeId: 'store-1', latitude: 12.9716, longitude: 77.5946 }],
    [
      {
        id: 'addr-1',
        customerId: 'cust-1',
        label: 'Home',
        addressLine1: '12 Main Rd',
        city: 'Bengaluru',
        state: 'KA',
        postalCode: '560001',
        latitude: 12.972,
        longitude: 77.595,
      },
    ],
    [{ id: 'cart-1', customerId: 'cust-1', storeId: 'store-1' }],
  ];

  const cartJoinItems = [
    {
      id: 'ci-1',
      catalogItemId: 'cat-1',
      variantId: null,
      quantity: 2,
      itemName: 'Dosa',
      basePrice: '100.00',
      itemStoreId: 'store-1',
      itemIsAvailable: true,
      variantCatalogItemId: null,
      variantPrice: null,
      variantIsAvailable: null,
    },
  ];

  return {
    select: () => ({
      from: () => {
        const idx = selectCall++;
        if (idx === 5) {
          return {
            innerJoin: () => ({
              leftJoin: () => ({
                where: async () => cartJoinItems,
              }),
            }),
          };
        }
        return {
          where: () => ({
            limit: async () => selectResults[idx] ?? [],
          }),
        };
      },
    }),
    transaction: async (cb: (tx: unknown) => Promise<unknown>) => {
      if (opts.txFail) {
        throw opts.txFail;
      }
      const fakeTx = {
        execute: async () => [],
        select: () => ({
          from: () => ({
            where: () => {
              const sIdx = txSelectCall++;
              if (sIdx === 0) {
                // restockOrReleaseOrderInventoryInTx -> orderItems
                return Promise.resolve([{ catalogItemId: 'cat-1', quantity: 2 }]);
              }
              // restockOrReleaseOrderInventoryInTx -> inventory.limit(1)
              return {
                limit: async () => [{ id: 'inv-1' }],
              };
            },
          }),
        }),
        insert: () => ({
          values: (vals: unknown) => {
            opts.onCommitOrder?.(vals);
            return Object.assign(Promise.resolve([]), {
              onConflictDoNothing: async () => [],
              returning: async () => [
                {
                  id: 'ord-cod-1',
                  orderNumber: 'ORD-2001',
                  status: 'confirmed',
                  paymentStatus: 'pending',
                  paymentMethod: 'cod',
                  totalAmount: '235.00',
                },
              ],
            });
          },
        }),
        update: () => ({
          set: (vals: unknown) => ({
            where: () => {
              opts.onOrderUpdate?.(vals);
              const uIdx = txUpdateCall++;
              if (uIdx === 0) {
                opts.onReserveUpdate?.();
              } else if (uIdx >= 3) {
                opts.onReleaseUpdate?.();
              }
              return Object.assign(Promise.resolve([]), {
                returning: async () => [{ id: 'inv-1' }],
              });
            },
          }),
        }),
        delete: (table: unknown) => ({
          where: async () => {
            if (table === database.cartItems) {
              opts.onCartDelete?.();
            }
            return [];
          },
        }),
      };
      return cb(fakeTx);
    },
  };
}

describe('Payment provider safety in OrdersController', () => {
  const customerIdentity = {
    userId: 'user-1',
    customerProfile: { id: 'cust-1' },
  } as never;

  it('rejects online order when PAYMENT_PROVIDER is unsupported, preserves cart, and frees idempotencyKey for retry', async () => {
    const envSpy = vi.spyOn(envModule, 'getServerEnv').mockReturnValue({
      NODE_ENV: 'production',
      PAYMENT_PROVIDER: 'stripe',
    } as never);
    let reserved = 0;
    let released = 0;
    let cartDeletes = 0;
    const updatedPayloads: unknown[] = [];
    const dbSpy = vi.spyOn(database, 'getDb').mockReturnValue(
      makeOrderDbMock({
        onReserveUpdate: () => {
          reserved += 1;
        },
        onReleaseUpdate: () => {
          released += 1;
        },
        onCartDelete: () => {
          cartDeletes += 1;
        },
        onOrderUpdate: (vals) => {
          updatedPayloads.push(vals);
        },
      }) as never,
    );

    try {
      const controller = new OrdersController({ notifyOrderParties: vi.fn() } as never);
      await expect(
        controller.createOrder(customerIdentity, {
          storeId: 'store-1',
          addressId: 'addr-1',
          orderType: 'food',
          paymentMethod: 'online',
          idempotencyKey: 'idem_unsupported_1234',
        }),
      ).rejects.toThrow(UnsupportedPaymentProviderError);
      expect(reserved).toBe(1);
      expect(released).toBe(1);
      expect(cartDeletes).toBe(0);
      expect(
        updatedPayloads.some(
          (p) =>
            typeof (p as { idempotencyKey?: string }).idempotencyKey === 'string' &&
            (p as { idempotencyKey: string }).idempotencyKey.includes(':failed:'),
        ),
      ).toBe(true);
    } finally {
      dbSpy.mockRestore();
      envSpy.mockRestore();
    }
  });

  it('preserves valid COD order creation even when PAYMENT_PROVIDER is non-mock', async () => {
    const envSpy = vi.spyOn(envModule, 'getServerEnv').mockReturnValue({
      NODE_ENV: 'production',
      PAYMENT_PROVIDER: 'stripe',
    } as never);
    const dbSpy = vi.spyOn(database, 'getDb').mockReturnValue(makeOrderDbMock({}) as never);

    try {
      const controller = new OrdersController({
        notifyOrderParties: vi.fn().mockResolvedValue(undefined),
      } as never);
      const res = await controller.createOrder(customerIdentity, {
        storeId: 'store-1',
        addressId: 'addr-1',
        orderType: 'food',
        paymentMethod: 'cod',
        idempotencyKey: 'idem_cod_valid_1234',
      });
      expect(res.status).toBe('confirmed');
      expect(res.paymentStatus).toBe('pending');
      expect(res.paymentMethod).toBe('cod');
    } finally {
      dbSpy.mockRestore();
      envSpy.mockRestore();
    }
  });

  it('does not call payment provider when DB transaction fails (no orphaned payment intent)', async () => {
    const envSpy = vi.spyOn(envModule, 'getServerEnv').mockReturnValue({
      NODE_ENV: 'test',
      PAYMENT_PROVIDER: 'mock',
    } as never);
    const paymentSpy = vi.spyOn(paymentsModule, 'createMockOrProviderPaymentIntent');
    const dbSpy = vi.spyOn(database, 'getDb').mockReturnValue(
      makeOrderDbMock({
        txFail: new BadRequestException('Offer redemption limit reached'),
      }) as never,
    );

    try {
      const controller = new OrdersController({ notifyOrderParties: vi.fn() } as never);
      await expect(
        controller.createOrder(customerIdentity, {
          storeId: 'store-1',
          addressId: 'addr-1',
          orderType: 'food',
          paymentMethod: 'online',
          idempotencyKey: 'idem_tx_fail_1234',
        }),
      ).rejects.toThrow(BadRequestException);
      expect(paymentSpy).not.toHaveBeenCalled();
    } finally {
      paymentSpy.mockRestore();
      dbSpy.mockRestore();
      envSpy.mockRestore();
    }
  });
});

describe('Order transaction, payment idempotency & bundle webhook sync (Task 2)', () => {
  const customerIdentity = {
    userId: 'user-1',
    customerProfile: { id: 'cust-1' },
  } as never;

  it('initiateOrderPayment uses deterministic idempotency and recovers valid recoverable pending sessions without duplicate charges', async () => {
    const envSpy = vi.spyOn(envModule, 'getServerEnv').mockReturnValue({
      NODE_ENV: 'test',
      PAYMENT_PROVIDER: 'mock',
    } as never);
    const paymentSpy = vi.spyOn(paymentsModule, 'createMockOrProviderPaymentIntent');

    let outerSelectCount = 0;
    let txSelectCount = 0;
    const orderRow = {
      id: 'ord-1',
      orderNumber: 'ORD-1001',
      customerId: 'cust-1',
      bundleId: null,
      status: 'payment_pending',
      paymentStatus: 'pending',
      paymentMethod: 'online',
      totalAmount: '250.00',
      currency: 'INR',
    };

    const dbSpy = vi.spyOn(database, 'getDb').mockReturnValue({
      select: () => ({
        from: () => ({
          where: () => ({
            limit: async () => {
              outerSelectCount += 1;
              return outerSelectCount === 1 ? [orderRow] : [];
            },
          }),
        }),
      }),
      transaction: async (cb: (tx: unknown) => Promise<unknown>) => {
        const fakeTx = {
          execute: async () => [],
          select: () => ({
            from: () => ({
              where: () => {
                const idx = txSelectCount++;
                if (idx === 0) return { limit: async () => [orderRow] };
                if (idx === 1) {
                  return {
                    limit: async () => [{ id: 'pay-1', orderId: 'ord-1', status: 'pending' }],
                  };
                }
                return Promise.resolve([
                  {
                    id: 'tx-1',
                    orderPaymentId: 'pay-1',
                    provider: 'stripe',
                    providerTransactionId: 'stripe_ord_pay_1',
                    transactionType: 'charge',
                    status: 'pending',
                    rawPayload: { recoverable: true },
                    createdAt: new Date(),
                  },
                ]);
              },
            }),
          }),
        };
        return cb(fakeTx);
      },
    } as never);

    try {
      const controller = new OrdersController({ notifyOrderParties: vi.fn() } as never);
      const res = await controller.initiateOrderPayment(customerIdentity, 'ord-1');
      expect(res.providerTransactionId).toBe('stripe_ord_pay_1');
      expect(res.status).toBe('pending');
      expect(paymentSpy).not.toHaveBeenCalled();
    } finally {
      paymentSpy.mockRestore();
      dbSpy.mockRestore();
      envSpy.mockRestore();
    }
  });

  it('initiateOrderPayment expires stale unrecoverable pending rows and advances deterministic attempt key, while rejecting concurrent in-flight initiation', async () => {
    const envSpy = vi.spyOn(envModule, 'getServerEnv').mockReturnValue({
      NODE_ENV: 'test',
      PAYMENT_PROVIDER: 'mock',
    } as never);
    const paymentSpy = vi.spyOn(paymentsModule, 'createMockOrProviderPaymentIntent');

    const orderRow = {
      id: 'ord-stale-1',
      orderNumber: 'ORD-1002',
      customerId: 'cust-1',
      bundleId: null,
      status: 'payment_pending',
      paymentStatus: 'pending',
      paymentMethod: 'online',
      totalAmount: '150.00',
      currency: 'INR',
    };

    let txSelectA = 0;
    const dbSpyA = vi.spyOn(database, 'getDb').mockReturnValue({
      select: () => ({
        from: () => ({
          where: () => ({
            limit: async () => [orderRow],
          }),
        }),
      }),
      transaction: async (cb: (tx: unknown) => Promise<unknown>) => {
        const fakeTx = {
          execute: async () => [],
          select: () => ({
            from: () => ({
              where: () => {
                const idx = txSelectA++;
                if (idx === 0) return { limit: async () => [orderRow] };
                if (idx === 1)
                  return { limit: async () => [{ id: 'pay-1', orderId: 'ord-stale-1' }] };
                return Promise.resolve([
                  {
                    id: 'tx-inflight',
                    orderPaymentId: 'pay-1',
                    transactionType: 'charge',
                    status: 'initiating',
                    createdAt: new Date(),
                  },
                ]);
              },
            }),
          }),
        };
        return cb(fakeTx);
      },
    } as never);

    try {
      const controller = new OrdersController({ notifyOrderParties: vi.fn() } as never);
      await expect(
        controller.initiateOrderPayment(customerIdentity, 'ord-stale-1'),
      ).rejects.toThrow(/already in progress/);
      expect(paymentSpy).not.toHaveBeenCalled();
    } finally {
      dbSpyA.mockRestore();
    }

    let txSelectB = 0;
    const updatedTxStatuses: unknown[] = [];
    const dbSpyB = vi.spyOn(database, 'getDb').mockReturnValue({
      select: () => ({
        from: () => ({
          where: () => ({
            limit: async () => [orderRow],
          }),
        }),
      }),
      transaction: async (cb: (tx: unknown) => Promise<unknown>) => {
        const fakeTx = {
          execute: async () => [],
          select: () => ({
            from: () => ({
              where: () => {
                const idx = txSelectB++;
                if (idx === 0) return { limit: async () => [orderRow] };
                if (idx === 1)
                  return { limit: async () => [{ id: 'pay-1', orderId: 'ord-stale-1' }] };
                if (idx === 2) {
                  return Promise.resolve([
                    {
                      id: 'tx-stale',
                      orderPaymentId: 'pay-1',
                      transactionType: 'charge',
                      status: 'pending',
                      rawPayload: null,
                      createdAt: new Date(Date.now() - 20 * 60 * 1000),
                    },
                  ]);
                }
                if (idx === 3 || idx === 4) {
                  return Promise.resolve([]);
                }
                return { limit: async () => [] };
              },
            }),
          }),
          update: () => ({
            set: (vals: unknown) => ({
              where: () => {
                updatedTxStatuses.push(vals);
                return Object.assign(Promise.resolve([]), {
                  returning: async () => [
                    { ...orderRow, status: 'confirmed', paymentStatus: 'captured' },
                  ],
                });
              },
            }),
          }),
          insert: () => ({
            values: () => ({
              returning: async () => [{ id: 'tx-attempt-2' }],
            }),
          }),
        };
        return cb(fakeTx);
      },
    } as never);

    try {
      const controller = new OrdersController({
        notifyOrderParties: vi.fn().mockResolvedValue(undefined),
      } as never);
      const res = await controller.initiateOrderPayment(customerIdentity, 'ord-stale-1');
      expect(res.status).toBe('captured');
      expect(paymentSpy).toHaveBeenCalledWith(
        'mock',
        expect.objectContaining({ idempotencyKey: 'pay_ord-stale-1_2' }),
      );
      expect(updatedTxStatuses).toContainEqual({ status: 'failed' });
    } finally {
      paymentSpy.mockRestore();
      dbSpyB.mockRestore();
      envSpy.mockRestore();
    }
  });

  it('PaymentsWebhookController treats duplicate capture on already-captured order idempotently and ignores late failure downgrade', async () => {
    const envSpy = vi.spyOn(envModule, 'getServerEnv').mockReturnValue({
      NODE_ENV: 'test',
      PAYMENT_PROVIDER: 'mock',
      PAYMENT_WEBHOOK_SECRET: 'whsec_test_secret',
    } as never);

    const updateSpy = vi.fn();
    let txSelectCall = 0;
    const fakeTx = {
      execute: async () => [],
      select: () => ({
        from: () => ({
          where: () => ({
            limit: async () => {
              const idx = txSelectCall++;
              if (idx === 0) return []; // no prior providerTransactionId
              if (idx === 1 || idx === 2) {
                return [
                  {
                    id: 'ord-1',
                    bundleId: null,
                    status: 'confirmed',
                    paymentStatus: 'captured',
                    totalAmount: '250.00',
                  },
                ];
              }
              return [{ id: 'pay-1' }];
            },
          }),
        }),
      }),
      update: updateSpy,
    };

    const dbSpy = vi.spyOn(database, 'getDb').mockReturnValue({
      transaction: async (cb: (tx: typeof fakeTx) => Promise<unknown>) => cb(fakeTx),
    } as never);

    try {
      const controller = new PaymentsWebhookController();

      // 1. Duplicate capture with new providerTransactionId
      const capBody = {
        event: 'payment.captured',
        providerTransactionId: 'tx_dup_cap_1',
        orderId: '00000000-0000-0000-0000-000000000001',
        amount: 250,
        status: 'captured' as const,
      };
      const capRaw = JSON.stringify(capBody);
      const capSig = createHmac('sha256', 'whsec_test_secret').update(capRaw).digest('hex');
      const capRes = await controller.handleWebhook(
        'mock',
        capSig,
        { rawBody: Buffer.from(capRaw) },
        capBody,
      );
      expect(capRes).toEqual({ received: true, deduplicated: true });
      expect(updateSpy).not.toHaveBeenCalled();

      // 2. Late failure event cannot downgrade captured order
      txSelectCall = 0;
      const failBody = {
        event: 'payment.failed',
        providerTransactionId: 'tx_late_fail_1',
        orderId: '00000000-0000-0000-0000-000000000001',
        amount: 250,
        status: 'failed' as const,
      };
      const failRaw = JSON.stringify(failBody);
      const failSig = createHmac('sha256', 'whsec_test_secret').update(failRaw).digest('hex');
      const failRes = await controller.handleWebhook(
        'mock',
        failSig,
        { rawBody: Buffer.from(failRaw) },
        failBody,
      );
      expect(failRes).toEqual({ received: true, deduplicated: true });
      expect(updateSpy).not.toHaveBeenCalled();
    } finally {
      dbSpy.mockRestore();
      envSpy.mockRestore();
    }
  });

  it('PaymentsWebhookController synchronizes bundle parent and all child orders on capture and failure', async () => {
    const envSpy = vi.spyOn(envModule, 'getServerEnv').mockReturnValue({
      NODE_ENV: 'test',
      PAYMENT_PROVIDER: 'mock',
      PAYMENT_WEBHOOK_SECRET: 'whsec_bundle_secret',
    } as never);

    const updatedStatuses: Array<{ table: unknown; values: unknown }> = [];
    let txSelectCall = 0;

    const fakeTx = {
      execute: async () => [],
      select: () => ({
        from: () => ({
          where: () => {
            const idx = txSelectCall++;
            if (idx === 0) return { limit: async () => [] }; // no existing providerTransactionId
            if (idx === 1 || idx === 2) {
              return {
                limit: async () => [
                  {
                    id: 'ord-a',
                    customerId: 'cust-1',
                    storeId: 'store-a',
                    bundleId: 'bnd-1',
                    status: 'payment_pending',
                    paymentStatus: 'pending',
                    totalAmount: '100.00',
                  },
                ],
              };
            }
            if (idx === 3) {
              return {
                limit: async () => [
                  { id: 'bnd-1', totalAmount: '250.00', status: 'payment_pending' },
                ],
              };
            }
            if (idx === 4) {
              return Promise.resolve([
                {
                  id: 'ord-a',
                  storeId: 'store-a',
                  bundleId: 'bnd-1',
                  status: 'payment_pending',
                  paymentStatus: 'pending',
                },
                {
                  id: 'ord-b',
                  storeId: 'store-b',
                  bundleId: 'bnd-1',
                  status: 'payment_pending',
                  paymentStatus: 'pending',
                },
              ]);
            }
            if (idx === 5) {
              return { limit: async () => [{ id: 'pay-bnd-1' }] };
            }
            return Object.assign(Promise.resolve([]), {
              limit: async () => [],
            });
          },
        }),
      }),
      update: (table: unknown) => ({
        set: (values: unknown) => ({
          where: () => {
            updatedStatuses.push({ table, values });
            return Object.assign(Promise.resolve([]), {
              returning: async () => [{ id: 'updated-1' }],
            });
          },
        }),
      }),
      insert: () => ({
        values: (vals: unknown) =>
          Object.assign(Promise.resolve([vals]), {
            onConflictDoNothing: () => ({
              returning: async () => [{ id: 'ptx-1' }],
            }),
          }),
      }),
      delete: () => ({
        where: async () => [],
      }),
    };

    const dbSpy = vi.spyOn(database, 'getDb').mockReturnValue({
      transaction: async (cb: (tx: typeof fakeTx) => Promise<unknown>) => cb(fakeTx),
    } as never);

    try {
      const controller = new PaymentsWebhookController();
      const body = {
        event: 'payment.captured',
        providerTransactionId: 'tx_bnd_cap_1',
        orderId: '00000000-0000-0000-0000-000000000001',
        amount: 250,
        status: 'captured' as const,
      };
      const raw = JSON.stringify(body);
      const sig = createHmac('sha256', 'whsec_bundle_secret').update(raw).digest('hex');
      const res = await controller.handleWebhook('mock', sig, { rawBody: Buffer.from(raw) }, body);

      expect(res).toEqual({ received: true, deduplicated: false });
      const bundleUpdate = updatedStatuses.find((u) => u.table === database.orderBundles);
      const orderUpdates = updatedStatuses.filter((u) => u.table === database.orders);
      expect(bundleUpdate?.values).toEqual({ paymentStatus: 'captured', status: 'confirmed' });
      expect(orderUpdates).toHaveLength(2);
      expect(orderUpdates[0]?.values).toEqual({ paymentStatus: 'captured', status: 'confirmed' });
      expect(orderUpdates[1]?.values).toEqual({ paymentStatus: 'captured', status: 'confirmed' });
    } finally {
      dbSpy.mockRestore();
      envSpy.mockRestore();
    }
  });

  it('PaymentsWebhookController cancels bundle parent, all child orders, and delivery job on bundle payment failure', async () => {
    const envSpy = vi.spyOn(envModule, 'getServerEnv').mockReturnValue({
      NODE_ENV: 'test',
      PAYMENT_PROVIDER: 'mock',
      PAYMENT_WEBHOOK_SECRET: 'whsec_bundle_fail',
    } as never);

    const updatedStatuses: Array<{ table: unknown; values: unknown }> = [];
    let txSelectCall = 0;

    const fakeTx = {
      execute: async () => [],
      select: () => ({
        from: () => ({
          where: () => {
            const idx = txSelectCall++;
            if (idx === 0) return { limit: async () => [] };
            if (idx === 1 || idx === 2) {
              return {
                limit: async () => [
                  {
                    id: 'ord-a',
                    bundleId: 'bnd-1',
                    status: 'payment_pending',
                    paymentStatus: 'pending',
                    totalAmount: '100.00',
                  },
                ],
              };
            }
            if (idx === 3) {
              return {
                limit: async () => [
                  { id: 'bnd-1', totalAmount: '250.00', status: 'payment_pending' },
                ],
              };
            }
            if (idx === 4) {
              return Promise.resolve([
                {
                  id: 'ord-a',
                  bundleId: 'bnd-1',
                  status: 'payment_pending',
                  paymentStatus: 'pending',
                },
                {
                  id: 'ord-b',
                  bundleId: 'bnd-1',
                  status: 'payment_pending',
                  paymentStatus: 'pending',
                },
              ]);
            }
            if (idx === 5) {
              return { limit: async () => [{ id: 'pay-bnd-1' }] };
            }
            return Object.assign(Promise.resolve([]), {
              limit: async () => [],
            });
          },
        }),
      }),
      update: (table: unknown) => ({
        set: (values: unknown) => ({
          where: () => {
            updatedStatuses.push({ table, values });
            return Object.assign(Promise.resolve([]), {
              returning: async () => [{ id: 'updated-1' }],
            });
          },
        }),
      }),
      insert: () => ({
        values: (vals: unknown) =>
          Object.assign(Promise.resolve([vals]), {
            onConflictDoNothing: () => ({
              returning: async () => [{ id: 'ptx-fail-1' }],
            }),
          }),
      }),
    };

    const dbSpy = vi.spyOn(database, 'getDb').mockReturnValue({
      transaction: async (cb: (tx: typeof fakeTx) => Promise<unknown>) => cb(fakeTx),
    } as never);

    try {
      const controller = new PaymentsWebhookController();
      const body = {
        event: 'payment.failed',
        providerTransactionId: 'tx_bnd_fail_1',
        orderId: '00000000-0000-0000-0000-000000000001',
        amount: 250,
        status: 'failed' as const,
      };
      const raw = JSON.stringify(body);
      const sig = createHmac('sha256', 'whsec_bundle_fail').update(raw).digest('hex');
      const res = await controller.handleWebhook('mock', sig, { rawBody: Buffer.from(raw) }, body);

      expect(res).toEqual({ received: true, deduplicated: false });
      const bundleUpdate = updatedStatuses.find((u) => u.table === database.orderBundles);
      const jobUpdate = updatedStatuses.find((u) => u.table === database.deliveryJobs);
      const orderUpdates = updatedStatuses.filter((u) => u.table === database.orders);
      expect(bundleUpdate?.values).toEqual({ paymentStatus: 'failed', status: 'cancelled' });
      expect(jobUpdate?.values).toEqual({ status: 'cancelled' });
      expect(orderUpdates).toHaveLength(2);
      expect(orderUpdates[0]?.values).toEqual({ paymentStatus: 'failed', status: 'cancelled' });
      expect(orderUpdates[1]?.values).toEqual({ paymentStatus: 'failed', status: 'cancelled' });
    } finally {
      dbSpy.mockRestore();
      envSpy.mockRestore();
    }
  });

  it('createBundledOrder preserves carts and rolls back bundle, child orders, delivery job, and stock on provider failure', async () => {
    const envSpy = vi.spyOn(envModule, 'getServerEnv').mockReturnValue({
      NODE_ENV: 'production',
      PAYMENT_PROVIDER: 'stripe',
    } as never);

    let storePick = 0;
    let cartPick = 0;
    let locPick = 0;
    let itemsPick = 0;
    let cartDeletes = 0;
    let releasedCount = 0;
    const compensatedUpdates: Array<{ table: unknown; values: unknown }> = [];

    const dbSpy = vi.spyOn(database, 'getDb').mockReturnValue({
      select: () => ({
        from: (table: unknown) => {
          if (table === database.orderBundles) {
            return { where: () => ({ limit: async () => [] }) };
          }
          if (table === database.customerAddresses) {
            return {
              where: () => ({
                limit: async () => [
                  {
                    id: 'addr-1',
                    customerId: 'cust-1',
                    label: 'Home',
                    addressLine1: '12 Main',
                    city: 'BLR',
                    state: 'KA',
                    postalCode: '560001',
                    latitude: 12.9716,
                    longitude: 77.5946,
                  },
                ],
              }),
            };
          }
          if (table === database.stores) {
            const s = storePick++ === 0 ? 'a' : 'b';
            return {
              where: () => ({
                limit: async () => [
                  {
                    id: `00000000-0000-0000-0000-00000000000${s === 'a' ? '1' : '2'}`,
                    merchantAccountId: `merch-${s}`,
                    name: `Store ${s}`,
                    isOpen: true,
                    verificationStatus: 'approved',
                    serviceRadiusKm: 10,
                  },
                ],
              }),
            };
          }
          if (table === database.storeLocations) {
            const s = locPick++ === 0 ? 'a' : 'b';
            return {
              where: () => ({
                limit: async () => [
                  {
                    storeId: `00000000-0000-0000-0000-00000000000${s === 'a' ? '1' : '2'}`,
                    latitude: 12.972,
                    longitude: 77.595,
                  },
                ],
              }),
            };
          }
          if (table === database.shoppingCarts) {
            const s = cartPick++ === 0 ? 'a' : 'b';
            return {
              where: () => ({
                limit: async () => [
                  {
                    id: `cart-${s}`,
                    customerId: 'cust-1',
                    storeId: `00000000-0000-0000-0000-00000000000${s === 'a' ? '1' : '2'}`,
                  },
                ],
              }),
            };
          }
          const sId =
            itemsPick++ === 0
              ? '00000000-0000-0000-0000-000000000001'
              : '00000000-0000-0000-0000-000000000002';
          return {
            innerJoin: () => ({
              leftJoin: () => ({
                where: async () => [
                  {
                    id: `ci-${itemsPick}`,
                    catalogItemId: `cat-${itemsPick}`,
                    variantId: null,
                    quantity: 1,
                    itemName: 'Item',
                    basePrice: '100.00',
                    itemStoreId: sId,
                    itemIsAvailable: true,
                    variantCatalogItemId: null,
                    variantPrice: null,
                    variantIsAvailable: null,
                  },
                ],
              }),
            }),
          };
        },
      }),
      transaction: async (cb: (tx: unknown) => Promise<unknown>) => {
        let txSelect = 0;
        const fakeTx = {
          select: () => ({
            from: () => ({
              where: () => {
                const sIdx = txSelect++;
                if (sIdx % 2 === 0) {
                  return Promise.resolve([
                    { catalogItemId: `cat-${sIdx === 0 ? 'a' : 'b'}`, quantity: 1 },
                  ]);
                }
                return { limit: async () => [{ id: `inv-${sIdx}` }] };
              },
            }),
          }),
          update: (table: unknown) => ({
            set: (values: unknown) => ({
              where: () => {
                compensatedUpdates.push({ table, values });
                if (
                  table === database.inventory &&
                  (values as { reservedQuantity?: unknown }).reservedQuantity
                ) {
                  releasedCount += 1;
                }
                return Object.assign(Promise.resolve([]), {
                  returning: async () => [{ id: 'inv-1' }],
                });
              },
            }),
          }),
          insert: (table: unknown) => ({
            values: () => ({
              returning: async () => {
                if (table === database.orderBundles) {
                  return [{ id: 'bnd-1', bundleNumber: 'BND-1', status: 'payment_pending' }];
                }
                if (table === database.orders) {
                  return [
                    { id: `ord-${Math.random().toString(36).slice(2, 6)}`, storeId: 'store-a' },
                  ];
                }
                return [{ id: 'row-1' }];
              },
            }),
          }),
          delete: (table: unknown) => ({
            where: async () => {
              if (table === database.cartItems) cartDeletes += 1;
              return [];
            },
          }),
        };
        return cb(fakeTx);
      },
    } as never);

    try {
      const controller = new OrdersController({ notifyBundleParties: vi.fn() } as never);
      await expect(
        controller.createBundledOrder(customerIdentity, {
          stores: [
            { storeId: '00000000-0000-0000-0000-000000000001', orderType: 'food' },
            { storeId: '00000000-0000-0000-0000-000000000002', orderType: 'grocery' },
          ],
          addressId: '00000000-0000-0000-0000-000000000003',
          paymentMethod: 'online',
          idempotencyKey: 'idem_bnd_fail_1234',
        }),
      ).rejects.toThrow(UnsupportedPaymentProviderError);

      expect(cartDeletes).toBe(0);
      expect(releasedCount).toBeGreaterThanOrEqual(2);
      expect(
        compensatedUpdates.some(
          (u) =>
            u.table === database.orderBundles &&
            (u.values as { status?: string }).status === 'cancelled',
        ),
      ).toBe(true);
      expect(
        compensatedUpdates.some(
          (u) =>
            u.table === database.deliveryJobs &&
            (u.values as { status?: string }).status === 'cancelled',
        ),
      ).toBe(true);
    } finally {
      dbSpy.mockRestore();
      envSpy.mockRestore();
    }
  });

  it('cancelCustomerOrder and refundOrder resolve shared bundle payment when invoked on non-first child order', async () => {
    const bundleRow = {
      id: 'bnd-1',
      totalAmount: '250.00',
      paymentStatus: 'captured',
      status: 'confirmed',
    };
    const childA = {
      id: 'ord-a',
      orderNumber: 'ORD-A',
      customerId: 'cust-1',
      merchantAccountId: 'merch-a',
      storeId: 'store-a',
      bundleId: 'bnd-1',
      status: 'confirmed',
      paymentStatus: 'captured',
      totalAmount: '150.00',
    };
    const childB = {
      id: 'ord-b',
      orderNumber: 'ORD-B',
      customerId: 'cust-1',
      merchantAccountId: 'merch-b',
      storeId: 'store-b',
      bundleId: 'bnd-1',
      status: 'confirmed',
      paymentStatus: 'captured',
      totalAmount: '100.00',
    };
    const sharedPayment = {
      id: 'pay-bnd-1',
      orderId: 'ord-a',
      provider: 'mock',
      status: 'captured',
    };

    const insertedRefunds: unknown[] = [];
    const updatedRecords: Array<{ table: unknown; values: unknown }> = [];
    let txSelectIdx = 0;

    const dbSpy = vi.spyOn(database, 'getDb').mockReturnValue({
      select: () => ({
        from: () => ({
          where: () => ({
            limit: async () => [childB], // invoked on non-first child order ord-b
          }),
        }),
      }),
      transaction: async (cb: (tx: unknown) => Promise<unknown>) => {
        const fakeTx = {
          execute: async () => [],
          select: () => ({
            from: () => ({
              where: () => {
                const idx = txSelectIdx++;
                if (idx === 0) return { limit: async () => [bundleRow] };
                if (idx === 1) return Promise.resolve([childA, childB]);
                if (idx === 2) return { limit: async () => [sharedPayment] };
                // restockOrReleaseOrderInventoryInTx + existingRefunds
                return Object.assign(Promise.resolve([]), { limit: async () => [] });
              },
            }),
          }),
          update: (table: unknown) => ({
            set: (values: unknown) => ({
              where: () => {
                updatedRecords.push({ table, values });
                return Object.assign(Promise.resolve([]), {
                  returning: async () => [{ ...childB, status: 'cancelled' }],
                });
              },
            }),
          }),
          insert: (table: unknown) => ({
            values: (vals: unknown) => {
              if (table === database.refunds) insertedRefunds.push(vals);
              return {
                returning: async () => [{ id: 'ref-bnd-1', ...(vals as Record<string, unknown>) }],
              };
            },
          }),
          delete: () => ({
            where: async () => [],
          }),
        };
        return cb(fakeTx);
      },
    } as never);

    try {
      const controller = new OrdersController({
        notifyOrderParties: vi.fn().mockResolvedValue(undefined),
      } as never);
      await controller.cancelCustomerOrder(customerIdentity, 'ord-b', { reason: 'Changed mind' });

      expect(insertedRefunds).toHaveLength(1);
      expect(
        (insertedRefunds[0] as { orderPaymentId: string; amount: string }).orderPaymentId,
      ).toBe('pay-bnd-1');
      expect((insertedRefunds[0] as { amount: string }).amount).toBe('250.00');
      expect(
        updatedRecords.some(
          (u) =>
            u.table === database.orderBundles &&
            (u.values as { paymentStatus?: string }).paymentStatus === 'refunded',
        ),
      ).toBe(true);
    } finally {
      dbSpy.mockRestore();
    }
  });

  it('PaymentsWebhookController serializes concurrent distinct-txId capture webhooks so inventory is deducted once', async () => {
    const envSpy = vi.spyOn(envModule, 'getServerEnv').mockReturnValue({
      NODE_ENV: 'test',
      PAYMENT_PROVIDER: 'mock',
      PAYMENT_WEBHOOK_SECRET: 'whsec_conc_secret',
    } as never);

    // Shared mutable state guarded by serialized transaction simulation (models pg_advisory_xact_lock)
    let lockChain = Promise.resolve();
    let orderState = {
      id: 'ord-conc-1',
      customerId: 'cust-1',
      storeId: 'store-1',
      bundleId: null as string | null,
      status: 'payment_pending',
      paymentStatus: 'pending',
      totalAmount: '200.00',
    };
    let inventoryDeductions = 0;

    const dbSpy = vi.spyOn(database, 'getDb').mockReturnValue({
      transaction: async (cb: (tx: unknown) => Promise<unknown>) => {
        const run = lockChain.then(async () => {
          let txSelect = 0;
          const fakeTx = {
            execute: async () => [],
            select: () => ({
              from: () => ({
                where: () => {
                  const idx = txSelect++;
                  if (idx === 0) return { limit: async () => [] }; // distinct txId
                  if (idx === 1 || idx === 2) return { limit: async () => [{ ...orderState }] };
                  if (idx === 3) return { limit: async () => [{ id: 'pay-1' }] };
                  if (idx === 4) return Promise.resolve([{ catalogItemId: 'cat-1', quantity: 1 }]); // orderItems
                  if (idx === 5) return { limit: async () => [{ id: 'inv-1' }] }; // inventory
                  return Promise.resolve([]);
                },
              }),
            }),
            update: (table: unknown) => ({
              set: (vals: unknown) => ({
                where: () => {
                  if (
                    table === database.orders &&
                    (vals as { paymentStatus?: string }).paymentStatus === 'captured'
                  ) {
                    if (orderState.paymentStatus === 'captured') {
                      return Object.assign(Promise.resolve([]), { returning: async () => [] });
                    }
                    orderState = { ...orderState, status: 'confirmed', paymentStatus: 'captured' };
                    return Object.assign(Promise.resolve([]), {
                      returning: async () => [{ ...orderState }],
                    });
                  }
                  if (table === database.inventory) {
                    inventoryDeductions += 1;
                  }
                  return Object.assign(Promise.resolve([]), { returning: async () => [] });
                },
              }),
            }),
            insert: () => ({
              values: (vals: unknown) =>
                Object.assign(Promise.resolve([vals]), {
                  onConflictDoNothing: () => ({ returning: async () => [{ id: 'ptx-1' }] }),
                }),
            }),
          };
          return cb(fakeTx);
        });
        lockChain = run.then(
          () => undefined,
          () => undefined,
        );
        return run;
      },
    } as never);

    try {
      const controller = new PaymentsWebhookController();
      const body1 = {
        event: 'payment.captured',
        providerTransactionId: 'tx_conc_1',
        orderId: '00000000-0000-0000-0000-000000000001',
        amount: 200,
        status: 'captured' as const,
      };
      const body2 = { ...body1, providerTransactionId: 'tx_conc_2' };
      const raw1 = JSON.stringify(body1);
      const raw2 = JSON.stringify(body2);
      const sig1 = createHmac('sha256', 'whsec_conc_secret').update(raw1).digest('hex');
      const sig2 = createHmac('sha256', 'whsec_conc_secret').update(raw2).digest('hex');

      const [r1, r2] = await Promise.all([
        controller.handleWebhook('mock', sig1, { rawBody: Buffer.from(raw1) }, body1),
        controller.handleWebhook('mock', sig2, { rawBody: Buffer.from(raw2) }, body2),
      ]);

      expect([r1.deduplicated, r2.deduplicated].sort()).toEqual([false, true]);
      expect(inventoryDeductions).toBe(1);
    } finally {
      dbSpy.mockRestore();
      envSpy.mockRestore();
    }
  });
});

describe('Exact cart-line snapshot cleanup & ambiguous payment recovery (Fix A & Fix B)', () => {
  const customerIdentity = {
    userId: 'user-1',
    customerProfile: { id: 'cust-1' },
  } as never;

  it('preserves newly added, recreated, note-edited, price-edited, and qty-restored cart lines while deleting only exact (id, version) submitted lines on webhook capture and duplicate webhooks', async () => {
    const envSpy = vi.spyOn(envModule, 'getServerEnv').mockReturnValue({
      NODE_ENV: 'test',
      PAYMENT_PROVIDER: 'mock',
      PAYMENT_WEBHOOK_SECRET: 'whsec_cart_snap',
    } as never);

    // Simulated live cart table:
    // - c1 (v1): submitted (c1, v1) -> unchanged -> SHOULD BE DELETED
    // - c2-recreated (v1): original c2 (v1) was removed and recreated with identical fields -> new ID -> SHOULD SURVIVE
    // - c3 (v2): notes changed after checkout -> version incremented -> SHOULD SURVIVE
    // - c4 (v2): unitPrice changed after checkout -> version incremented -> SHOULD SURVIVE
    // - c5 (v3): quantity changed 1->2->1 (restored) after checkout -> version=3 != 1 -> SHOULD SURVIVE
    // - c6 (v1): newly added while pending -> SHOULD SURVIVE
    const liveCartRows = [
      {
        id: 'c1',
        cartId: 'cart-a',
        catalogItemId: 'cat-1',
        variantId: null,
        quantity: 2,
        unitPrice: '100.00',
        notes: null,
        version: 1,
      },
      {
        id: 'c2-recreated',
        cartId: 'cart-a',
        catalogItemId: 'cat-2',
        variantId: 'var-2',
        quantity: 1,
        unitPrice: '50.00',
        notes: null,
        version: 1,
      },
      {
        id: 'c3',
        cartId: 'cart-a',
        catalogItemId: 'cat-3',
        variantId: null,
        quantity: 1,
        unitPrice: '60.00',
        notes: 'extra spicy',
        version: 2,
      },
      {
        id: 'c4',
        cartId: 'cart-a',
        catalogItemId: 'cat-4',
        variantId: null,
        quantity: 1,
        unitPrice: '75.00',
        notes: null,
        version: 2,
      },
      {
        id: 'c5',
        cartId: 'cart-a',
        catalogItemId: 'cat-5',
        variantId: null,
        quantity: 1,
        unitPrice: '40.00',
        notes: null,
        version: 3,
      },
      {
        id: 'c6',
        cartId: 'cart-a',
        catalogItemId: 'cat-6',
        variantId: null,
        quantity: 1,
        unitPrice: '30.00',
        notes: null,
        version: 1,
      },
    ];
    let orderRow = {
      id: 'ord-snap-1',
      customerId: 'cust-1',
      storeId: 'store-a',
      bundleId: null as string | null,
      status: 'payment_pending',
      paymentStatus: 'pending',
      totalAmount: '300.00',
    };
    const seenTxIds = new Set<string>();

    const dbSpy = vi.spyOn(database, 'getDb').mockReturnValue({
      transaction: async (cb: (tx: unknown) => Promise<unknown>) => {
        const fakeTx = {
          execute: async () => [],
          select: () => ({
            from: (table: unknown) => ({
              where: () => {
                if (table === database.paymentTransactions) {
                  return {
                    limit: async () => (seenTxIds.has('tx_snap_1') ? [{ id: 'ptx-1' }] : []),
                  };
                }
                if (table === database.orders) {
                  return { limit: async () => [{ ...orderRow }] };
                }
                if (table === database.orderPayments) {
                  return { limit: async () => [{ id: 'pay-snap-1' }] };
                }
                if (table === database.orderItems) {
                  return Promise.resolve([
                    { sourceCartItemId: 'c1', sourceCartItemVersion: 1 },
                    { sourceCartItemId: 'c2', sourceCartItemVersion: 1 },
                    { sourceCartItemId: 'c3', sourceCartItemVersion: 1 },
                    { sourceCartItemId: 'c4', sourceCartItemVersion: 1 },
                    { sourceCartItemId: 'c5', sourceCartItemVersion: 1 },
                  ]);
                }
                if (table === database.inventory) {
                  return { limit: async () => [] };
                }
                return Promise.resolve([]);
              },
            }),
          }),
          update: (table: unknown) => ({
            set: (vals: unknown) => ({
              where: () => {
                if (
                  table === database.orders &&
                  (vals as { paymentStatus?: string }).paymentStatus === 'captured'
                ) {
                  orderRow = { ...orderRow, status: 'confirmed', paymentStatus: 'captured' };
                  return Object.assign(Promise.resolve([]), {
                    returning: async () => [{ ...orderRow }],
                  });
                }
                return Object.assign(Promise.resolve([]), { returning: async () => [] });
              },
            }),
          }),
          insert: (table: unknown) => ({
            values: (vals: unknown) => {
              if (table === database.paymentTransactions) {
                seenTxIds.add((vals as { providerTransactionId: string }).providerTransactionId);
              }
              return Object.assign(Promise.resolve([vals]), {
                onConflictDoNothing: () => ({ returning: async () => [{ id: 'ptx-1' }] }),
              });
            },
          }),
          delete: (table: unknown) => ({
            where: async (cond: unknown) => {
              if (table === database.cartItems) {
                const params: unknown[] = [];
                const walk = (node: unknown) => {
                  if (!node || typeof node !== 'object') return;
                  const rec = node as { value?: unknown; queryChunks?: unknown[] };
                  if ('value' in rec && rec.value !== undefined) {
                    params.push(rec.value);
                  }
                  if (Array.isArray(rec.queryChunks)) {
                    for (const c of rec.queryChunks) walk(c);
                  }
                };
                walk(cond);
                const idx = liveCartRows.findIndex(
                  (r) => params.includes(r.id) && params.includes(r.version),
                );
                if (idx >= 0) {
                  liveCartRows.splice(idx, 1);
                }
              }
              return [];
            },
          }),
        };
        return cb(fakeTx);
      },
    } as never);

    try {
      const controller = new PaymentsWebhookController();
      const body = {
        event: 'payment.captured',
        providerTransactionId: 'tx_snap_1',
        orderId: '00000000-0000-0000-0000-000000000001',
        amount: 300,
        status: 'captured' as const,
      };
      const raw = JSON.stringify(body);
      const sig = createHmac('sha256', 'whsec_cart_snap').update(raw).digest('hex');

      const res1 = await controller.handleWebhook('mock', sig, { rawBody: Buffer.from(raw) }, body);
      expect(res1).toEqual({ received: true, deduplicated: false });
      expect(liveCartRows.map((r) => r.id)).toEqual(['c2-recreated', 'c3', 'c4', 'c5', 'c6']);

      // Simulate customer editing c6 and re-delivering duplicate webhook
      liveCartRows[4]!.version = 2;
      const res2 = await controller.handleWebhook('mock', sig, { rawBody: Buffer.from(raw) }, body);
      expect(res2).toEqual({ received: true, deduplicated: true });
      expect(liveCartRows.map((r) => r.id)).toEqual(['c2-recreated', 'c3', 'c4', 'c5', 'c6']);
    } finally {
      dbSpy.mockRestore();
      envSpy.mockRestore();
    }
  });

  it('increments cartItems.version on addToCart update and updateCartItem', async () => {
    const updatedPayloads: Array<Record<string, unknown>> = [];
    const dbSpy = vi.spyOn(database, 'getDb').mockReturnValue({
      select: () => ({
        from: () => ({
          innerJoin: () => ({
            where: () => ({
              limit: async () => [{ id: 'ci-1', cartId: 'cart-1', customerId: 'cust-1' }],
            }),
          }),
        }),
      }),
      update: () => ({
        set: (vals: Record<string, unknown>) => {
          updatedPayloads.push(vals);
          return {
            where: () => ({
              returning: async () => [{ id: 'ci-1', ...vals, version: 2 }],
            }),
          };
        },
      }),
    } as never);

    try {
      const controller = new OrdersController({ notifyOrderParties: vi.fn() } as never);
      await controller.updateCartItem(customerIdentity, '00000000-0000-0000-0000-000000000010', {
        quantity: 3,
        notes: 'less oil',
      });
      expect(updatedPayloads).toHaveLength(1);
      expect(updatedPayloads[0]).toHaveProperty('version');
      expect(updatedPayloads[0]?.quantity).toBe(3);
      expect(updatedPayloads[0]?.notes).toBe('less oil');
    } finally {
      dbSpy.mockRestore();
    }
  });

  it('persists sourceCartItemId & sourceCartItemVersion and uses (id, version) cleanup on single-store COD and direct payment capture', async () => {
    const envSpy = vi.spyOn(envModule, 'getServerEnv').mockReturnValue({
      NODE_ENV: 'test',
      PAYMENT_PROVIDER: 'mock',
    } as never);

    for (const method of ['cod', 'online'] as const) {
      const insertedOrderItems: Array<Record<string, unknown>> = [];
      const liveCartRows = [
        { id: 'ci-1', version: 1 },
        { id: 'ci-other', version: 1 },
      ];
      let selectIdx = 0;

      const dbSpy = vi.spyOn(database, 'getDb').mockReturnValue({
        select: () => ({
          from: () => {
            const idx = selectIdx++;
            if (idx === 5) {
              return {
                innerJoin: () => ({
                  leftJoin: () => ({
                    where: async () => [
                      {
                        id: 'ci-1',
                        catalogItemId: 'cat-1',
                        variantId: null,
                        quantity: 2,
                        version: 1,
                        itemName: 'Dosa',
                        basePrice: '100.00',
                        itemStoreId: 'store-1',
                        itemIsAvailable: true,
                        variantCatalogItemId: null,
                        variantPrice: null,
                        variantIsAvailable: null,
                      },
                    ],
                  }),
                }),
              };
            }
            const results = [
              [],
              [
                {
                  id: 'store-1',
                  merchantAccountId: 'merch-1',
                  name: 'Alpha Foods',
                  isOpen: true,
                  verificationStatus: 'approved',
                  serviceRadiusKm: 10,
                },
              ],
              [{ storeId: 'store-1', latitude: 12.9716, longitude: 77.5946 }],
              [
                {
                  id: 'addr-1',
                  customerId: 'cust-1',
                  label: 'Home',
                  addressLine1: '12 Main Rd',
                  city: 'Bengaluru',
                  state: 'KA',
                  postalCode: '560001',
                  latitude: 12.972,
                  longitude: 77.595,
                },
              ],
              [{ id: 'cart-1', customerId: 'cust-1', storeId: 'store-1' }],
            ];
            return { where: () => ({ limit: async () => results[idx] ?? [] }) };
          },
        }),
        transaction: async (cb: (tx: unknown) => Promise<unknown>) => {
          const fakeTx = {
            execute: async () => [],
            select: () => ({
              from: (table: unknown) => ({
                where: () => {
                  if (table === database.orderItems) {
                    return Promise.resolve([
                      {
                        sourceCartItemId: 'ci-1',
                        sourceCartItemVersion: 1,
                        catalogItemId: 'cat-1',
                        quantity: 2,
                      },
                    ]);
                  }
                  return { limit: async () => [{ id: 'inv-1' }] };
                },
              }),
            }),
            update: () => ({
              set: () => ({
                where: () =>
                  Object.assign(Promise.resolve([]), {
                    returning: async () => [
                      {
                        id: 'ord-direct-1',
                        orderNumber: 'ORD-2001',
                        storeId: 'store-1',
                        status: 'confirmed',
                        paymentStatus: method === 'cod' ? 'pending' : 'captured',
                      },
                    ],
                  }),
              }),
            }),
            insert: (table: unknown) => ({
              values: (vals: unknown) => {
                if (table === database.orderItems && Array.isArray(vals)) {
                  insertedOrderItems.push(...(vals as Array<Record<string, unknown>>));
                }
                return Object.assign(Promise.resolve([vals]), {
                  returning: async () => [
                    {
                      id: 'ord-direct-1',
                      orderNumber: 'ORD-2001',
                      storeId: 'store-1',
                      status: method === 'cod' ? 'confirmed' : 'payment_pending',
                    },
                  ],
                  onConflictDoNothing: () => ({ returning: async () => [] }),
                });
              },
            }),
            delete: (table: unknown) => ({
              where: async (cond: unknown) => {
                if (table === database.cartItems) {
                  const params: unknown[] = [];
                  const walk = (node: unknown) => {
                    if (!node || typeof node !== 'object') return;
                    const rec = node as { value?: unknown; queryChunks?: unknown[] };
                    if ('value' in rec && rec.value !== undefined) params.push(rec.value);
                    if (Array.isArray(rec.queryChunks)) rec.queryChunks.forEach(walk);
                  };
                  walk(cond);
                  const idx = liveCartRows.findIndex(
                    (r) => params.includes(r.id) && params.includes(r.version),
                  );
                  if (idx >= 0) liveCartRows.splice(idx, 1);
                }
                return [];
              },
            }),
          };
          return cb(fakeTx);
        },
      } as never);

      try {
        const controller = new OrdersController({
          notifyOrderParties: vi.fn().mockResolvedValue(undefined),
        } as never);
        await controller.createOrder(customerIdentity, {
          storeId: 'store-1',
          addressId: 'addr-1',
          orderType: 'food',
          paymentMethod: method,
          idempotencyKey: `idem_${method}_snap_1`,
        });

        expect(insertedOrderItems[0]).toMatchObject({
          sourceCartItemId: 'ci-1',
          sourceCartItemVersion: 1,
        });
        expect(liveCartRows.map((r) => r.id)).toEqual(['ci-other']);
      } finally {
        dbSpy.mockRestore();
      }
    }
    envSpy.mockRestore();
  });

  it('persists sourceCartItemId & sourceCartItemVersion and preserves edited/recreated lines on bundled COD and bundled direct capture', async () => {
    const envSpy = vi.spyOn(envModule, 'getServerEnv').mockReturnValue({
      NODE_ENV: 'test',
      PAYMENT_PROVIDER: 'mock',
    } as never);

    for (const method of ['cod', 'online'] as const) {
      const insertedOrderItems: Array<Record<string, unknown>> = [];
      // Store 1 line ci-s1 (v1) unchanged -> deleted; Store 2 line ci-s2 edited to v2 -> preserved!
      const liveCartRows = [
        { id: 'ci-s1', version: 1 },
        { id: 'ci-s2', version: 2 },
      ];
      let selectIdx = 0;

      const dbSpy = vi.spyOn(database, 'getDb').mockReturnValue({
        select: () => ({
          from: (table: unknown) => {
            if (table === database.cartItems) {
              const storeNum = selectIdx++;
              const isS1 = storeNum % 2 === 0;
              return {
                innerJoin: () => ({
                  leftJoin: () => ({
                    where: async () => [
                      {
                        id: isS1 ? 'ci-s1' : 'ci-s2',
                        catalogItemId: isS1 ? 'cat-1' : 'cat-2',
                        variantId: null,
                        quantity: 1,
                        version: 1,
                        itemName: isS1 ? 'Item 1' : 'Item 2',
                        basePrice: '100.00',
                        itemStoreId: isS1 ? 'store-1' : 'store-2',
                        itemIsAvailable: true,
                        variantCatalogItemId: null,
                        variantPrice: null,
                        variantIsAvailable: null,
                      },
                    ],
                  }),
                }),
              };
            }
            const store1 = {
              id: 'store-1',
              merchantAccountId: 'm1',
              name: 'S1',
              isOpen: true,
              verificationStatus: 'approved',
              serviceRadiusKm: 10,
            };
            const store2 = {
              id: 'store-2',
              merchantAccountId: 'm2',
              name: 'S2',
              isOpen: true,
              verificationStatus: 'approved',
              serviceRadiusKm: 10,
            };
            return {
              where: () => ({
                limit: async () => {
                  if (table === database.orderBundles) return [];
                  if (table === database.customerAddresses) {
                    return [
                      {
                        id: 'addr-1',
                        customerId: 'cust-1',
                        label: 'Home',
                        addressLine1: '12 Main Rd',
                        city: 'Bengaluru',
                        state: 'KA',
                        postalCode: '560001',
                        latitude: 12.972,
                        longitude: 77.595,
                      },
                    ];
                  }
                  if (table === database.stores) {
                    return selectIdx++ % 2 === 0 ? [store1] : [store2];
                  }
                  if (table === database.storeLocations) {
                    return [{ storeId: 'store-1', latitude: 12.9716, longitude: 77.5946 }];
                  }
                  if (table === database.shoppingCarts) {
                    return [{ id: 'cart-1', customerId: 'cust-1', storeId: 'store-1' }];
                  }
                  return [];
                },
              }),
            };
          },
        }),
        transaction: async (cb: (tx: unknown) => Promise<unknown>) => {
          let orderCreateCount = 0;
          let oiSelectCount = 0;
          const fakeTx = {
            execute: async () => [],
            select: () => ({
              from: (table: unknown) => ({
                where: () => {
                  if (table === database.orderItems) {
                    const oiIdx = oiSelectCount++;
                    return Promise.resolve([
                      oiIdx % 2 === 0
                        ? {
                            sourceCartItemId: 'ci-s1',
                            sourceCartItemVersion: 1,
                            catalogItemId: 'cat-1',
                            quantity: 1,
                          }
                        : {
                            sourceCartItemId: 'ci-s2',
                            sourceCartItemVersion: 1,
                            catalogItemId: 'cat-2',
                            quantity: 1,
                          },
                    ]);
                  }
                  return { limit: async () => [{ id: 'inv-1' }] };
                },
              }),
            }),
            update: (table: unknown) => ({
              set: () => ({
                where: () =>
                  Object.assign(Promise.resolve([]), {
                    returning: async () =>
                      table === database.orderBundles
                        ? [{ id: 'bnd-1', bundleNumber: 'BND-1', status: 'confirmed' }]
                        : [
                            { id: 'ord-c1', storeId: 'store-1', status: 'confirmed' },
                            { id: 'ord-c2', storeId: 'store-2', status: 'confirmed' },
                          ],
                  }),
              }),
            }),
            insert: (table: unknown) => ({
              values: (vals: unknown) => {
                if (table === database.orderItems && Array.isArray(vals)) {
                  insertedOrderItems.push(...(vals as Array<Record<string, unknown>>));
                }
                if (table === database.orders) {
                  const idx = orderCreateCount++;
                  return Object.assign(Promise.resolve([vals]), {
                    returning: async () => [
                      {
                        id: idx === 0 ? 'ord-c1' : 'ord-c2',
                        storeId: idx === 0 ? 'store-1' : 'store-2',
                        status: method === 'cod' ? 'confirmed' : 'payment_pending',
                      },
                    ],
                  });
                }
                return Object.assign(Promise.resolve([vals]), {
                  returning: async () => [{ id: 'bnd-1', bundleNumber: 'BND-1' }],
                  onConflictDoNothing: () => ({ returning: async () => [] }),
                });
              },
            }),
            delete: (table: unknown) => ({
              where: async (cond: unknown) => {
                if (table === database.cartItems) {
                  const params: unknown[] = [];
                  const walk = (node: unknown) => {
                    if (!node || typeof node !== 'object') return;
                    const rec = node as { value?: unknown; queryChunks?: unknown[] };
                    if ('value' in rec && rec.value !== undefined) params.push(rec.value);
                    if (Array.isArray(rec.queryChunks)) rec.queryChunks.forEach(walk);
                  };
                  walk(cond);
                  const idx = liveCartRows.findIndex(
                    (r) => params.includes(r.id) && params.includes(r.version),
                  );
                  if (idx >= 0) liveCartRows.splice(idx, 1);
                }
                return [];
              },
            }),
          };
          return cb(fakeTx);
        },
      } as never);

      try {
        const controller = new OrdersController({
          notifyOrderParties: vi.fn().mockResolvedValue(undefined),
        } as never);
        await controller.createBundledOrder(customerIdentity, {
          addressId: 'addr-1',
          paymentMethod: method,
          idempotencyKey: `idem_bnd_${method}_1`,
          stores: [
            { storeId: 'store-1', orderType: 'food' },
            { storeId: 'store-2', orderType: 'grocery' },
          ],
        });

        expect(insertedOrderItems).toEqual(
          expect.arrayContaining([
            expect.objectContaining({ sourceCartItemId: 'ci-s1', sourceCartItemVersion: 1 }),
            expect.objectContaining({ sourceCartItemId: 'ci-s2', sourceCartItemVersion: 1 }),
          ]),
        );
        expect(liveCartRows.map((r) => r.id)).toEqual(['ci-s2']);
      } finally {
        dbSpy.mockRestore();
      }
    }
    envSpy.mockRestore();
  });

  it('does not treat a broad BadRequestException from provider adapter as a definitive failure', async () => {
    const envSpy = vi.spyOn(envModule, 'getServerEnv').mockReturnValue({
      NODE_ENV: 'test',
      PAYMENT_PROVIDER: 'mock',
    } as never);
    const paymentSpy = vi
      .spyOn(paymentsModule, 'createMockOrProviderPaymentIntent')
      .mockRejectedValueOnce(new BadRequestException('Gateway ambiguous 502'));

    let released = 0;
    const insertedTxPayloads: unknown[] = [];
    const updatedOrderPayloads: unknown[] = [];

    const dbSpy = vi.spyOn(database, 'getDb').mockReturnValue(
      makeOrderDbMock({
        onReleaseUpdate: () => {
          released += 1;
        },
        onOrderUpdate: (vals) => {
          updatedOrderPayloads.push(vals);
        },
        onCommitOrder: (vals) => {
          if ((vals as { rawPayload?: unknown }).rawPayload) {
            insertedTxPayloads.push(vals);
          }
        },
      }) as never,
    );

    try {
      const controller = new OrdersController({ notifyOrderParties: vi.fn() } as never);
      await expect(
        controller.createOrder(customerIdentity, {
          storeId: 'store-1',
          addressId: 'addr-1',
          orderType: 'food',
          paymentMethod: 'online',
          idempotencyKey: 'idem_broad_400_1234',
        }),
      ).rejects.toThrow('Gateway ambiguous 502');

      expect(released).toBe(0);
      expect(
        updatedOrderPayloads.some((p) => (p as { status?: string }).status === 'cancelled'),
      ).toBe(false);
      expect(insertedTxPayloads).toContainEqual(
        expect.objectContaining({
          status: 'pending',
          rawPayload: expect.objectContaining({ reconciliationRequired: true }),
        }),
      );
    } finally {
      paymentSpy.mockRestore();
      dbSpy.mockRestore();
      envSpy.mockRestore();
    }
  });

  it('preserves PAYMENT_PENDING order, stock, idempotencyKey, and records reconciliationRequired on ambiguous provider timeout', async () => {
    const envSpy = vi.spyOn(envModule, 'getServerEnv').mockReturnValue({
      NODE_ENV: 'test',
      PAYMENT_PROVIDER: 'mock',
    } as never);
    const paymentSpy = vi
      .spyOn(paymentsModule, 'createMockOrProviderPaymentIntent')
      .mockRejectedValueOnce(new Error('ETIMEDOUT: gateway timeout'));

    let cartDeletes = 0;
    let released = 0;
    const insertedTxPayloads: unknown[] = [];
    const updatedOrderPayloads: unknown[] = [];

    const dbSpy = vi.spyOn(database, 'getDb').mockReturnValue(
      makeOrderDbMock({
        onCartDelete: () => {
          cartDeletes += 1;
        },
        onReleaseUpdate: () => {
          released += 1;
        },
        onOrderUpdate: (vals) => {
          updatedOrderPayloads.push(vals);
        },
        onCommitOrder: (vals) => {
          if ((vals as { rawPayload?: unknown }).rawPayload) {
            insertedTxPayloads.push(vals);
          }
        },
      }) as never,
    );

    try {
      const controller = new OrdersController({ notifyOrderParties: vi.fn() } as never);
      await expect(
        controller.createOrder(customerIdentity, {
          storeId: 'store-1',
          addressId: 'addr-1',
          orderType: 'food',
          paymentMethod: 'online',
          idempotencyKey: 'idem_timeout_1234',
        }),
      ).rejects.toThrow('ETIMEDOUT: gateway timeout');

      // Cart preserved, stock NOT released, order NOT cancelled/renamed, reconciliationRequired persisted
      expect(cartDeletes).toBe(0);
      expect(released).toBe(0);
      expect(
        updatedOrderPayloads.some((p) => (p as { status?: string }).status === 'cancelled'),
      ).toBe(false);
      expect(insertedTxPayloads).toContainEqual(
        expect.objectContaining({
          status: 'pending',
          rawPayload: expect.objectContaining({ reconciliationRequired: true }),
        }),
      );
    } finally {
      paymentSpy.mockRestore();
      dbSpy.mockRestore();
      envSpy.mockRestore();
    }
  });

  it('replays the exact same providerTransactionId for an abandoned initiating attempt without creating an independent charge', async () => {
    const envSpy = vi.spyOn(envModule, 'getServerEnv').mockReturnValue({
      NODE_ENV: 'test',
      PAYMENT_PROVIDER: 'mock',
    } as never);
    const paymentSpy = vi.spyOn(paymentsModule, 'createMockOrProviderPaymentIntent');

    const orderRow = {
      id: 'ord-abandoned-1',
      orderNumber: 'ORD-1099',
      customerId: 'cust-1',
      bundleId: null,
      status: 'payment_pending',
      paymentStatus: 'pending',
      paymentMethod: 'online',
      totalAmount: '180.00',
      currency: 'INR',
    };

    let txSelectIdx = 0;
    const dbSpy = vi.spyOn(database, 'getDb').mockReturnValue({
      select: () => ({
        from: () => ({
          where: () => ({
            limit: async () => [orderRow],
          }),
        }),
      }),
      transaction: async (cb: (tx: unknown) => Promise<unknown>) => {
        const fakeTx = {
          execute: async () => [],
          select: () => ({
            from: () => ({
              where: () => {
                const idx = txSelectIdx++;
                if (idx === 0) return { limit: async () => [orderRow] };
                if (idx === 1)
                  return { limit: async () => [{ id: 'pay-ab-1', orderId: 'ord-abandoned-1' }] };
                if (idx === 2) {
                  return Promise.resolve([
                    {
                      id: 'tx-ab-1',
                      orderPaymentId: 'pay-ab-1',
                      provider: 'mock',
                      providerTransactionId: 'pay_ord-abandoned-1_1',
                      transactionType: 'charge',
                      status: 'initiating',
                      createdAt: new Date(Date.now() - 5 * 60 * 1000), // 5 min old -> stale/abandoned
                    },
                  ]);
                }
                if (idx === 3 || idx === 4) {
                  return Promise.resolve([]);
                }
                return { limit: async () => [] };
              },
            }),
          }),
          update: () => ({
            set: () => ({
              where: () =>
                Object.assign(Promise.resolve([]), {
                  returning: async () => [
                    { ...orderRow, status: 'confirmed', paymentStatus: 'captured' },
                  ],
                }),
            }),
          }),
          insert: () => ({
            values: () => ({
              returning: async () => [{ id: 'hist-1' }],
            }),
          }),
          delete: () => ({
            where: async () => [],
          }),
        };
        return cb(fakeTx);
      },
    } as never);

    try {
      const controller = new OrdersController({
        notifyOrderParties: vi.fn().mockResolvedValue(undefined),
      } as never);
      const res = await controller.initiateOrderPayment(customerIdentity, 'ord-abandoned-1');
      expect(res.status).toBe('captured');
      // Must replay the SAME attempt key pay_ord-abandoned-1_1, never pay_ord-abandoned-1_2
      expect(paymentSpy).toHaveBeenCalledWith(
        'mock',
        expect.objectContaining({ idempotencyKey: 'pay_ord-abandoned-1_1' }),
      );
    } finally {
      paymentSpy.mockRestore();
      dbSpy.mockRestore();
      envSpy.mockRestore();
    }
  });

  it('initiateOrderPayment capture deletes only exact (id, version) submitted cart line inside capture tx and preserves added, recreated, and modified lines', async () => {
    const envSpy = vi.spyOn(envModule, 'getServerEnv').mockReturnValue({
      NODE_ENV: 'test',
      PAYMENT_PROVIDER: 'mock',
    } as never);

    const liveCartRows = [
      { id: 'c1', cartId: 'cart-1', catalogItemId: 'cat-1', quantity: 2, version: 1 },
      { id: 'c2-recreated', cartId: 'cart-1', catalogItemId: 'cat-2', quantity: 1, version: 1 },
      {
        id: 'c3',
        cartId: 'cart-1',
        catalogItemId: 'cat-3',
        quantity: 1,
        notes: 'edited',
        version: 2,
      },
      { id: 'c4', cartId: 'cart-1', catalogItemId: 'cat-4', quantity: 1, version: 1 },
    ];
    let deletedInsideTx = false;

    const orderRow = {
      id: 'ord-init-cap-1',
      orderNumber: 'ORD-3001',
      customerId: 'cust-1',
      storeId: 'store-1',
      bundleId: null,
      status: 'payment_pending',
      paymentStatus: 'pending',
      paymentMethod: 'online',
      totalAmount: '250.00',
      currency: 'INR',
    };

    let txCount = 0;
    const dbSpy = vi.spyOn(database, 'getDb').mockReturnValue({
      select: () => ({
        from: () => ({
          where: () => ({
            limit: async () => [orderRow],
          }),
        }),
      }),
      transaction: async (cb: (tx: unknown) => Promise<unknown>) => {
        const currentTx = ++txCount;
        const fakeTx = {
          execute: async () => [],
          select: () => ({
            from: (table: unknown) => ({
              where: () => {
                if (table === database.orders) return { limit: async () => [orderRow] };
                if (table === database.orderPayments)
                  return { limit: async () => [{ id: 'pay-init-1', orderId: orderRow.id }] };
                if (table === database.paymentTransactions) return Promise.resolve([]);
                if (table === database.orderItems) {
                  return Promise.resolve([
                    {
                      sourceCartItemId: 'c1',
                      sourceCartItemVersion: 1,
                      catalogItemId: 'cat-1',
                      quantity: 2,
                    },
                    {
                      sourceCartItemId: 'c2',
                      sourceCartItemVersion: 1,
                      catalogItemId: 'cat-2',
                      quantity: 1,
                    },
                    {
                      sourceCartItemId: 'c3',
                      sourceCartItemVersion: 1,
                      catalogItemId: 'cat-3',
                      quantity: 1,
                    },
                  ]);
                }
                if (table === database.inventory) return { limit: async () => [{ id: 'inv-1' }] };
                return Promise.resolve([]);
              },
            }),
          }),
          update: () => ({
            set: () => ({
              where: () =>
                Object.assign(Promise.resolve([]), {
                  returning: async () => [
                    { ...orderRow, status: 'confirmed', paymentStatus: 'captured' },
                  ],
                }),
            }),
          }),
          insert: () => ({
            values: () => ({
              returning: async () => [{ id: 'tx-init-1' }],
            }),
          }),
          delete: (table: unknown) => ({
            where: async (cond: unknown) => {
              if (table === database.cartItems) {
                expect(currentTx).toBe(2); // must happen inside Step 3 capture transaction
                deletedInsideTx = true;
                const params: unknown[] = [];
                const walk = (node: unknown) => {
                  if (!node || typeof node !== 'object') return;
                  const rec = node as { value?: unknown; queryChunks?: unknown[] };
                  if ('value' in rec && rec.value !== undefined) params.push(rec.value);
                  if (Array.isArray(rec.queryChunks)) rec.queryChunks.forEach(walk);
                };
                walk(cond);
                const idx = liveCartRows.findIndex(
                  (r) => params.includes(r.id) && params.includes(r.version),
                );
                if (idx >= 0) liveCartRows.splice(idx, 1);
              }
              return [];
            },
          }),
        };
        return cb(fakeTx);
      },
    } as never);

    try {
      const controller = new OrdersController({
        notifyOrderParties: vi.fn().mockResolvedValue(undefined),
      } as never);
      const res = await controller.initiateOrderPayment(customerIdentity, 'ord-init-cap-1');
      expect(res.status).toBe('captured');
      expect(deletedInsideTx).toBe(true);
      expect(liveCartRows.map((r) => r.id)).toEqual(['c2-recreated', 'c3', 'c4']);
    } finally {
      dbSpy.mockRestore();
      envSpy.mockRestore();
    }
  });

  it('initiateOrderPayment bundle capture deletes only exact (id, version) submitted cart lines across bundle child orders', async () => {
    const envSpy = vi.spyOn(envModule, 'getServerEnv').mockReturnValue({
      NODE_ENV: 'test',
      PAYMENT_PROVIDER: 'mock',
    } as never);

    const liveCartRows = [
      { id: 'b1', cartId: 'cart-s1', catalogItemId: 'cat-1', quantity: 1, version: 1 },
      { id: 'b2', cartId: 'cart-s2', catalogItemId: 'cat-2', quantity: 1, version: 2 }, // modified after checkout
      { id: 'b3', cartId: 'cart-s2', catalogItemId: 'cat-3', quantity: 1, version: 1 }, // newly added
    ];

    const child1 = {
      id: 'ord-bnd-1',
      orderNumber: 'ORD-B1',
      customerId: 'cust-1',
      storeId: 'store-1',
      bundleId: 'bnd-init-1',
      status: 'payment_pending',
      paymentStatus: 'pending',
      paymentMethod: 'online',
      totalAmount: '100.00',
      currency: 'INR',
    };
    const child2 = {
      ...child1,
      id: 'ord-bnd-2',
      orderNumber: 'ORD-B2',
      storeId: 'store-2',
    };
    const bundleRow = {
      id: 'bnd-init-1',
      customerId: 'cust-1',
      status: 'payment_pending',
      paymentStatus: 'pending',
      totalAmount: '200.00',
    };

    const dbSpy = vi.spyOn(database, 'getDb').mockReturnValue({
      select: () => ({
        from: () => ({
          where: () => ({
            limit: async () => [child1],
          }),
        }),
      }),
      transaction: async (cb: (tx: unknown) => Promise<unknown>) => {
        let oiQueryCount = 0;
        let ordQueryCount = 0;
        const fakeTx = {
          execute: async () => [],
          select: () => ({
            from: (table: unknown) => ({
              where: () => {
                if (table === database.orders) {
                  const idx = ordQueryCount++;
                  return Object.assign(Promise.resolve([child1, child2]), {
                    limit: async () => [idx === 0 ? child1 : child1],
                  });
                }
                if (table === database.orderBundles) return { limit: async () => [bundleRow] };
                if (table === database.orderPayments)
                  return { limit: async () => [{ id: 'pay-bnd-1', orderId: child1.id }] };
                if (table === database.paymentTransactions) return Promise.resolve([]);
                if (table === database.orderItems) {
                  const idx = oiQueryCount++;
                  // First 2 queries = deductCapturedInventoryInTx; next 2 queries = clearSubmittedOrderCartLinesInTx
                  if (idx === 0 || idx === 2) {
                    return Promise.resolve([
                      {
                        sourceCartItemId: 'b1',
                        sourceCartItemVersion: 1,
                        catalogItemId: 'cat-1',
                        quantity: 1,
                      },
                    ]);
                  }
                  return Promise.resolve([
                    {
                      sourceCartItemId: 'b2',
                      sourceCartItemVersion: 1,
                      catalogItemId: 'cat-2',
                      quantity: 1,
                    },
                  ]);
                }
                if (table === database.inventory) return { limit: async () => [{ id: 'inv-1' }] };
                return Promise.resolve([]);
              },
            }),
          }),
          update: () => ({
            set: () => ({
              where: () =>
                Object.assign(Promise.resolve([]), {
                  returning: async () => [
                    { ...child1, status: 'confirmed', paymentStatus: 'captured' },
                  ],
                }),
            }),
          }),
          insert: () => ({
            values: () => ({
              returning: async () => [{ id: 'tx-bnd-init-1' }],
            }),
          }),
          delete: (table: unknown) => ({
            where: async (cond: unknown) => {
              if (table === database.cartItems) {
                const params: unknown[] = [];
                const walk = (node: unknown) => {
                  if (!node || typeof node !== 'object') return;
                  const rec = node as { value?: unknown; queryChunks?: unknown[] };
                  if ('value' in rec && rec.value !== undefined) params.push(rec.value);
                  if (Array.isArray(rec.queryChunks)) rec.queryChunks.forEach(walk);
                };
                walk(cond);
                const idx = liveCartRows.findIndex(
                  (r) => params.includes(r.id) && params.includes(r.version),
                );
                if (idx >= 0) liveCartRows.splice(idx, 1);
              }
              return [];
            },
          }),
        };
        return cb(fakeTx);
      },
    } as never);

    try {
      const controller = new OrdersController({
        notifyOrderParties: vi.fn().mockResolvedValue(undefined),
      } as never);
      const res = await controller.initiateOrderPayment(customerIdentity, 'ord-bnd-1');
      expect(res.status).toBe('captured');
      expect(liveCartRows.map((r) => r.id)).toEqual(['b2', 'b3']);
    } finally {
      dbSpy.mockRestore();
      envSpy.mockRestore();
    }
  });

  it('initiateOrderPayment capture deletes only exact (id, version) submitted cart line inside capture tx and preserves added, recreated, and modified lines', async () => {
    const envSpy = vi.spyOn(envModule, 'getServerEnv').mockReturnValue({
      NODE_ENV: 'test',
      PAYMENT_PROVIDER: 'mock',
    } as never);

    const liveCartRows = [
      { id: 'c1', cartId: 'cart-1', catalogItemId: 'cat-1', quantity: 2, version: 1 },
      { id: 'c2-recreated', cartId: 'cart-1', catalogItemId: 'cat-2', quantity: 1, version: 1 },
      {
        id: 'c3',
        cartId: 'cart-1',
        catalogItemId: 'cat-3',
        quantity: 1,
        notes: 'edited',
        version: 2,
      },
      { id: 'c4', cartId: 'cart-1', catalogItemId: 'cat-4', quantity: 1, version: 1 },
    ];
    let deletedInsideTx = false;

    const orderRow = {
      id: 'ord-init-cap-1',
      orderNumber: 'ORD-3001',
      customerId: 'cust-1',
      storeId: 'store-1',
      bundleId: null,
      status: 'payment_pending',
      paymentStatus: 'pending',
      paymentMethod: 'online',
      totalAmount: '250.00',
      currency: 'INR',
    };

    let txCount = 0;
    const dbSpy = vi.spyOn(database, 'getDb').mockReturnValue({
      select: () => ({
        from: () => ({
          where: () => ({
            limit: async () => [orderRow],
          }),
        }),
      }),
      transaction: async (cb: (tx: unknown) => Promise<unknown>) => {
        const currentTx = ++txCount;
        const fakeTx = {
          execute: async () => [],
          select: () => ({
            from: (table: unknown) => ({
              where: () => {
                if (table === database.orders) return { limit: async () => [orderRow] };
                if (table === database.orderPayments)
                  return { limit: async () => [{ id: 'pay-init-1', orderId: orderRow.id }] };
                if (table === database.paymentTransactions) return Promise.resolve([]);
                if (table === database.orderItems) {
                  return Promise.resolve([
                    {
                      sourceCartItemId: 'c1',
                      sourceCartItemVersion: 1,
                      catalogItemId: 'cat-1',
                      quantity: 2,
                    },
                    {
                      sourceCartItemId: 'c2',
                      sourceCartItemVersion: 1,
                      catalogItemId: 'cat-2',
                      quantity: 1,
                    },
                    {
                      sourceCartItemId: 'c3',
                      sourceCartItemVersion: 1,
                      catalogItemId: 'cat-3',
                      quantity: 1,
                    },
                  ]);
                }
                if (table === database.inventory) return { limit: async () => [{ id: 'inv-1' }] };
                return Promise.resolve([]);
              },
            }),
          }),
          update: () => ({
            set: () => ({
              where: () =>
                Object.assign(Promise.resolve([]), {
                  returning: async () => [
                    { ...orderRow, status: 'confirmed', paymentStatus: 'captured' },
                  ],
                }),
            }),
          }),
          insert: () => ({
            values: () => ({
              returning: async () => [{ id: 'tx-init-1' }],
            }),
          }),
          delete: (table: unknown) => ({
            where: async (cond: unknown) => {
              if (table === database.cartItems) {
                expect(currentTx).toBe(2); // must happen inside Step 3 capture transaction
                deletedInsideTx = true;
                const params: unknown[] = [];
                const walk = (node: unknown) => {
                  if (!node || typeof node !== 'object') return;
                  const rec = node as { value?: unknown; queryChunks?: unknown[] };
                  if ('value' in rec && rec.value !== undefined) params.push(rec.value);
                  if (Array.isArray(rec.queryChunks)) rec.queryChunks.forEach(walk);
                };
                walk(cond);
                const idx = liveCartRows.findIndex(
                  (r) => params.includes(r.id) && params.includes(r.version),
                );
                if (idx >= 0) liveCartRows.splice(idx, 1);
              }
              return [];
            },
          }),
        };
        return cb(fakeTx);
      },
    } as never);

    try {
      const controller = new OrdersController({
        notifyOrderParties: vi.fn().mockResolvedValue(undefined),
      } as never);
      const res = await controller.initiateOrderPayment(customerIdentity, 'ord-init-cap-1');
      expect(res.status).toBe('captured');
      expect(deletedInsideTx).toBe(true);
      expect(liveCartRows.map((r) => r.id)).toEqual(['c2-recreated', 'c3', 'c4']);
    } finally {
      dbSpy.mockRestore();
      envSpy.mockRestore();
    }
  });

  it('initiateOrderPayment bundle capture deletes only exact (id, version) submitted cart lines across bundle child orders', async () => {
    const envSpy = vi.spyOn(envModule, 'getServerEnv').mockReturnValue({
      NODE_ENV: 'test',
      PAYMENT_PROVIDER: 'mock',
    } as never);

    const liveCartRows = [
      { id: 'b1', cartId: 'cart-s1', catalogItemId: 'cat-1', quantity: 1, version: 1 },
      { id: 'b2', cartId: 'cart-s2', catalogItemId: 'cat-2', quantity: 1, version: 2 }, // modified after checkout
      { id: 'b3', cartId: 'cart-s2', catalogItemId: 'cat-3', quantity: 1, version: 1 }, // newly added
    ];

    const child1 = {
      id: 'ord-bnd-1',
      orderNumber: 'ORD-B1',
      customerId: 'cust-1',
      storeId: 'store-1',
      bundleId: 'bnd-init-1',
      status: 'payment_pending',
      paymentStatus: 'pending',
      paymentMethod: 'online',
      totalAmount: '100.00',
      currency: 'INR',
    };
    const child2 = {
      ...child1,
      id: 'ord-bnd-2',
      orderNumber: 'ORD-B2',
      storeId: 'store-2',
    };
    const bundleRow = {
      id: 'bnd-init-1',
      customerId: 'cust-1',
      status: 'payment_pending',
      paymentStatus: 'pending',
      totalAmount: '200.00',
    };

    const dbSpy = vi.spyOn(database, 'getDb').mockReturnValue({
      select: () => ({
        from: () => ({
          where: () => ({
            limit: async () => [child1],
          }),
        }),
      }),
      transaction: async (cb: (tx: unknown) => Promise<unknown>) => {
        let oiQueryCount = 0;
        let ordQueryCount = 0;
        const fakeTx = {
          execute: async () => [],
          select: () => ({
            from: (table: unknown) => ({
              where: () => {
                if (table === database.orders) {
                  const idx = ordQueryCount++;
                  return Object.assign(Promise.resolve([child1, child2]), {
                    limit: async () => [idx === 0 ? child1 : child1],
                  });
                }
                if (table === database.orderBundles) return { limit: async () => [bundleRow] };
                if (table === database.orderPayments)
                  return { limit: async () => [{ id: 'pay-bnd-1', orderId: child1.id }] };
                if (table === database.paymentTransactions) return Promise.resolve([]);
                if (table === database.orderItems) {
                  const idx = oiQueryCount++;
                  // First 2 queries = deductCapturedInventoryInTx; next 2 queries = clearSubmittedOrderCartLinesInTx
                  if (idx === 0 || idx === 2) {
                    return Promise.resolve([
                      {
                        sourceCartItemId: 'b1',
                        sourceCartItemVersion: 1,
                        catalogItemId: 'cat-1',
                        quantity: 1,
                      },
                    ]);
                  }
                  return Promise.resolve([
                    {
                      sourceCartItemId: 'b2',
                      sourceCartItemVersion: 1,
                      catalogItemId: 'cat-2',
                      quantity: 1,
                    },
                  ]);
                }
                if (table === database.inventory) return { limit: async () => [{ id: 'inv-1' }] };
                return Promise.resolve([]);
              },
            }),
          }),
          update: () => ({
            set: () => ({
              where: () =>
                Object.assign(Promise.resolve([]), {
                  returning: async () => [
                    { ...child1, status: 'confirmed', paymentStatus: 'captured' },
                  ],
                }),
            }),
          }),
          insert: () => ({
            values: () => ({
              returning: async () => [{ id: 'tx-bnd-init-1' }],
            }),
          }),
          delete: (table: unknown) => ({
            where: async (cond: unknown) => {
              if (table === database.cartItems) {
                const params: unknown[] = [];
                const walk = (node: unknown) => {
                  if (!node || typeof node !== 'object') return;
                  const rec = node as { value?: unknown; queryChunks?: unknown[] };
                  if ('value' in rec && rec.value !== undefined) params.push(rec.value);
                  if (Array.isArray(rec.queryChunks)) rec.queryChunks.forEach(walk);
                };
                walk(cond);
                const idx = liveCartRows.findIndex(
                  (r) => params.includes(r.id) && params.includes(r.version),
                );
                if (idx >= 0) liveCartRows.splice(idx, 1);
              }
              return [];
            },
          }),
        };
        return cb(fakeTx);
      },
    } as never);

    try {
      const controller = new OrdersController({
        notifyOrderParties: vi.fn().mockResolvedValue(undefined),
      } as never);
      const res = await controller.initiateOrderPayment(customerIdentity, 'ord-bnd-1');
      expect(res.status).toBe('captured');
      expect(liveCartRows.map((r) => r.id)).toEqual(['b2', 'b3']);
    } finally {
      dbSpy.mockRestore();
      envSpy.mockRestore();
    }
  });
});

describe('Bundle checkout quote endpoint (POST /orders/bundle/quote)', () => {
  const customerIdentity = {
    userId: 'user-1',
    customerProfile: { id: 'cust-1' },
  } as never;

  function makeBundleQuoteReadDb(opts?: {
    store1Price?: string;
    store2Available?: boolean;
    store2Lat?: number;
    store2Lon?: number;
  }) {
    const store1 = {
      id: 'store-1',
      merchantAccountId: 'm1',
      name: 'Spice Kitchen',
      isOpen: true,
      verificationStatus: 'approved',
      serviceRadiusKm: 15,
    };
    const store2 = {
      id: 'store-2',
      merchantAccountId: 'm2',
      name: 'Fresh Mart',
      isOpen: true,
      verificationStatus: 'approved',
      serviceRadiusKm: 15,
    };
    let storeCall = 0;
    let locCall = 0;
    let cartCall = 0;
    let itemCall = 0;
    const insertSpy = vi.fn();
    const updateSpy = vi.fn();
    const deleteSpy = vi.fn();
    const txSpy = vi.fn();

    const db = {
      select: () => ({
        from: (table: unknown) => {
          if (table === database.cartItems) {
            return {
              innerJoin: () => ({
                leftJoin: () => ({
                  where: async () => {
                    const isS1 = itemCall++ % 2 === 0;
                    return [
                      {
                        id: isS1 ? 'ci-1' : 'ci-2',
                        catalogItemId: isS1 ? 'cat-1' : 'cat-2',
                        variantId: null,
                        quantity: isS1 ? 2 : 1,
                        version: 1,
                        itemName: isS1 ? 'Biryani' : 'Milk',
                        basePrice: isS1 ? (opts?.store1Price ?? '150.00') : '60.00',
                        itemStoreId: isS1 ? 'store-1' : 'store-2',
                        itemIsAvailable: isS1 ? true : (opts?.store2Available ?? true),
                        variantCatalogItemId: null,
                        variantPrice: null,
                        variantIsAvailable: null,
                      },
                    ];
                  },
                }),
              }),
            };
          }
          return {
            where: () => ({
              limit: async () => {
                if (table === database.customerAddresses) {
                  return [
                    {
                      id: 'addr-1',
                      customerId: 'cust-1',
                      label: 'Home',
                      addressLine1: '12 Main Rd',
                      city: 'Bengaluru',
                      state: 'KA',
                      postalCode: '560001',
                      latitude: 12.978,
                      longitude: 77.602,
                    },
                  ];
                }
                if (table === database.stores) {
                  return storeCall++ % 2 === 0 ? [store1] : [store2];
                }
                if (table === database.storeLocations) {
                  return locCall++ % 2 === 0
                    ? [{ storeId: 'store-1', latitude: 12.9716, longitude: 77.5946 }]
                    : [
                        {
                          storeId: 'store-2',
                          latitude: opts?.store2Lat ?? 12.975,
                          longitude: opts?.store2Lon ?? 77.599,
                        },
                      ];
                }
                if (table === database.shoppingCarts) {
                  return cartCall++ % 2 === 0
                    ? [{ id: 'cart-1', customerId: 'cust-1', storeId: 'store-1' }]
                    : [{ id: 'cart-2', customerId: 'cust-1', storeId: 'store-2' }];
                }
                return [];
              },
            }),
          };
        },
      }),
      insert: insertSpy,
      update: updateSpy,
      delete: deleteSpy,
      transaction: txSpy,
    };
    return { db, insertSpy, updateSpy, deleteSpy, txSpy };
  }

  it('returns authoritative multi-store bundle quote with stop sequence, extra stop fee, tax, and zero DB mutations', async () => {
    const { db, insertSpy, updateSpy, deleteSpy, txSpy } = makeBundleQuoteReadDb();
    const dbSpy = vi.spyOn(database, 'getDb').mockReturnValue(db as never);

    try {
      const controller = new OrdersController({ notifyOrderParties: vi.fn() } as never);
      const quote = await controller.quoteBundledOrder(customerIdentity, {
        addressId: 'addr-1',
        stores: [
          { storeId: 'store-1', orderType: 'food' },
          { storeId: 'store-2', orderType: 'grocery' },
        ],
      });

      // Store 1: 2 * 150 = 300; Store 2: 1 * 60 = 60 -> subtotal 360, tax 18
      expect(quote.subtotal).toBe(360);
      expect(quote.taxAmount).toBe(18);
      expect(quote.discountAmount).toBe(0);
      expect(quote.extraStopCount).toBe(1);
      expect(quote.extraStopSurcharge).toBe(15);
      expect(quote.deliveryFee).toBeGreaterThanOrEqual(40);
      expect(quote.totalAmount).toBe(360 + quote.deliveryFee + 18);
      expect(quote.offerSupported).toBe(false);
      expect(quote.appliedOfferCode).toBeNull();
      expect(quote.orderedStops.map((s) => s.storeId)).toEqual(['store-2', 'store-1']);
      expect(quote.stores).toHaveLength(2);
      expect(quote.stores[0]).toMatchObject({ storeId: 'store-1', subtotal: 300, itemCount: 2 });
      expect(quote.stores[1]).toMatchObject({ storeId: 'store-2', subtotal: 60, itemCount: 1 });

      // Zero mutations during quote generation
      expect(insertSpy).not.toHaveBeenCalled();
      expect(updateSpy).not.toHaveBeenCalled();
      expect(deleteSpy).not.toHaveBeenCalled();
      expect(txSpy).not.toHaveBeenCalled();
    } finally {
      dbSpy.mockRestore();
    }
  });

  it('rejects un-onboarded customer, unavailable items, duplicate stores, offerCode, and stores > MAX_BUNDLE_DISTANCE_KM', async () => {
    const controller = new OrdersController({ notifyOrderParties: vi.fn() } as never);

    await expect(
      controller.quoteBundledOrder({ userId: 'u-1', customerProfile: null } as never, {
        addressId: 'addr-1',
        stores: [
          { storeId: 'store-1', orderType: 'food' },
          { storeId: 'store-2', orderType: 'grocery' },
        ],
      }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      controller.quoteBundledOrder(customerIdentity, {
        addressId: 'addr-1',
        offerCode: 'SAVE10',
        stores: [
          { storeId: 'store-1', orderType: 'food' },
          { storeId: 'store-2', orderType: 'grocery' },
        ],
      }),
    ).rejects.toThrow('Offer codes are not supported for bundled orders');

    const dbSpyDup = vi
      .spyOn(database, 'getDb')
      .mockReturnValue(makeBundleQuoteReadDb().db as never);
    try {
      await expect(
        controller.quoteBundledOrder(customerIdentity, {
          addressId: 'addr-1',
          stores: [
            { storeId: 'store-1', orderType: 'food' },
            { storeId: 'store-1', orderType: 'grocery' },
          ],
        }),
      ).rejects.toThrow('Duplicate store IDs are not allowed in a bundle');
    } finally {
      dbSpyDup.mockRestore();
    }

    const dbSpyUnavail = vi
      .spyOn(database, 'getDb')
      .mockReturnValue(makeBundleQuoteReadDb({ store2Available: false }).db as never);
    try {
      await expect(
        controller.quoteBundledOrder(customerIdentity, {
          addressId: 'addr-1',
          stores: [
            { storeId: 'store-1', orderType: 'food' },
            { storeId: 'store-2', orderType: 'grocery' },
          ],
        }),
      ).rejects.toThrow(BadRequestException);
    } finally {
      dbSpyUnavail.mockRestore();
    }

    const dbSpyFar = vi
      .spyOn(database, 'getDb')
      .mockReturnValue(makeBundleQuoteReadDb({ store2Lat: 13.5, store2Lon: 78.0 }).db as never);
    try {
      await expect(
        controller.quoteBundledOrder(customerIdentity, {
          addressId: 'addr-1',
          stores: [
            { storeId: 'store-1', orderType: 'food' },
            { storeId: 'store-2', orderType: 'grocery' },
          ],
        }),
      ).rejects.toThrow(BadRequestException);
    } finally {
      dbSpyFar.mockRestore();
    }
  });

  it('maintains exact pricing parity with createBundledOrder and recalculates on stale quote when catalog price changes', async () => {
    const envSpy = vi.spyOn(envModule, 'getServerEnv').mockReturnValue({
      NODE_ENV: 'test',
      PAYMENT_PROVIDER: 'mock',
    } as never);

    // 1. Get initial quote at 150.00 per item (subtotal = 360)
    const { db: quoteDb } = makeBundleQuoteReadDb({ store1Price: '150.00' });
    const dbSpy1 = vi.spyOn(database, 'getDb').mockReturnValue(quoteDb as never);
    let initialQuote: Awaited<ReturnType<OrdersController['quoteBundledOrder']>>;
    try {
      const controller = new OrdersController({ notifyOrderParties: vi.fn() } as never);
      initialQuote = await controller.quoteBundledOrder(customerIdentity, {
        addressId: 'addr-1',
        stores: [
          { storeId: 'store-1', orderType: 'food' },
          { storeId: 'store-2', orderType: 'grocery' },
        ],
      });
    } finally {
      dbSpy1.mockRestore();
    }

    // 2. Run createBundledOrder with same inputs AND then with changed catalog price (200.00)
    for (const price of ['150.00', '200.00'] as const) {
      const { db: readPart } = makeBundleQuoteReadDb({ store1Price: price });
      let createdBundlePayload: Record<string, unknown> | null = null;
      let storeOrderCall = 0;

      const fullDb = {
        ...readPart,
        select: () => ({
          from: (table: unknown) => {
            if (table === database.orderBundles) {
              return { where: () => ({ limit: async () => [] }) };
            }
            return readPart.select().from(table);
          },
        }),
        transaction: async (cb: (tx: unknown) => Promise<unknown>) => {
          const fakeTx = {
            execute: async () => [],
            select: () => ({
              from: () => ({
                where: () =>
                  Object.assign(Promise.resolve([]), { limit: async () => [{ id: 'inv-1' }] }),
              }),
            }),
            update: () => ({
              set: () => ({
                where: () =>
                  Object.assign(Promise.resolve([]), { returning: async () => [{ id: 'inv-1' }] }),
              }),
            }),
            insert: (table: unknown) => ({
              values: (vals: unknown) => {
                if (table === database.orderBundles) {
                  createdBundlePayload = vals as Record<string, unknown>;
                  return { returning: async () => [{ id: 'bnd-p1', ...(vals as object) }] };
                }
                if (table === database.orders) {
                  const idx = storeOrderCall++;
                  return {
                    returning: async () => [
                      {
                        id: idx === 0 ? 'ord-p1' : 'ord-p2',
                        storeId: idx === 0 ? 'store-1' : 'store-2',
                        ...(vals as object),
                      },
                    ],
                  };
                }
                return Object.assign(Promise.resolve([vals]), {
                  returning: async () => [{ id: 'row-1', ...(vals as object) }],
                  onConflictDoNothing: () => ({ returning: async () => [] }),
                });
              },
            }),
            delete: () => ({ where: async () => [] }),
          };
          return cb(fakeTx);
        },
      };

      const dbSpy2 = vi.spyOn(database, 'getDb').mockReturnValue(fullDb as never);
      try {
        const controller = new OrdersController({
          notifyOrderParties: vi.fn().mockResolvedValue(undefined),
        } as never);
        await controller.createBundledOrder(customerIdentity, {
          addressId: 'addr-1',
          paymentMethod: 'cod',
          idempotencyKey: `idem_parity_${price}`,
          stores: [
            { storeId: 'store-1', orderType: 'food' },
            { storeId: 'store-2', orderType: 'grocery' },
          ],
        });

        if (price === '150.00') {
          expect(createdBundlePayload).toMatchObject({
            subtotal: initialQuote.subtotal.toFixed(2),
            deliveryFee: initialQuote.deliveryFee.toFixed(2),
            taxAmount: initialQuote.taxAmount.toFixed(2),
            totalAmount: initialQuote.totalAmount.toFixed(2),
          });
        } else {
          // Stale quote was 360 subtotal; server recalculated 2*200 + 60 = 460 subtotal, 23 tax
          expect(createdBundlePayload).toMatchObject({
            subtotal: '460.00',
            taxAmount: '23.00',
            deliveryFee: initialQuote.deliveryFee.toFixed(2),
            totalAmount: (460 + initialQuote.deliveryFee + 23).toFixed(2),
          });
        }
      } finally {
        dbSpy2.mockRestore();
      }
    }
    envSpy.mockRestore();
  });
});

describe('Single-order quote & createOrder parity (POST /orders/quote)', () => {
  const customerIdentity = {
    userId: 'user-1',
    customerProfile: { id: 'cust-1' },
  } as never;

  it('returns authoritative single-order quote from persisted cart with offer discount, tax, deliveryFee, currency, and zero DB mutations', async () => {
    const insertSpy = vi.fn();
    const updateSpy = vi.fn();
    const deleteSpy = vi.fn();
    const txSpy = vi.fn();

    let offerQueryCount = 0;
    const dbSpy = vi.spyOn(database, 'getDb').mockReturnValue({
      select: () => ({
        from: (table: unknown) => {
          if (table === database.cartItems) {
            return {
              innerJoin: () => ({
                leftJoin: () => ({
                  where: async () => [
                    {
                      id: 'ci-1',
                      catalogItemId: 'cat-1',
                      variantId: null,
                      quantity: 2,
                      version: 1,
                      itemName: 'Biryani',
                      basePrice: '150.00',
                      itemStoreId: 'store-1',
                      itemIsAvailable: true,
                      variantCatalogItemId: null,
                      variantPrice: null,
                      variantIsAvailable: null,
                    },
                  ],
                }),
              }),
            };
          }
          return {
            where: () => {
              if (table === database.offerRedemptions) {
                offerQueryCount++;
                return Promise.resolve([]);
              }
              return {
                limit: async () => {
                  if (table === database.stores) {
                    return [
                      {
                        id: 'store-1',
                        merchantAccountId: 'merch-1',
                        name: 'Alpha Foods',
                        isOpen: true,
                        verificationStatus: 'approved',
                        serviceRadiusKm: 10,
                      },
                    ];
                  }
                  if (table === database.storeLocations) {
                    return [{ storeId: 'store-1', latitude: 12.9716, longitude: 77.5946 }];
                  }
                  if (table === database.customerAddresses) {
                    return [
                      {
                        id: 'addr-1',
                        customerId: 'cust-1',
                        latitude: 12.972,
                        longitude: 77.595,
                      },
                    ];
                  }
                  if (table === database.shoppingCarts) {
                    return [{ id: 'cart-1', customerId: 'cust-1', storeId: 'store-1' }];
                  }
                  if (table === database.offers) {
                    return [
                      {
                        id: 'off-1',
                        storeId: 'store-1',
                        code: 'SAVE10',
                        discountType: 'percentage',
                        discountValue: '10',
                        minOrderAmount: '100.00',
                        maxRedemptions: 100,
                        maxRedemptionsPerCustomer: 5,
                        isActive: true,
                      },
                    ];
                  }
                  return [];
                },
              };
            },
          };
        },
      }),
      insert: insertSpy,
      update: updateSpy,
      delete: deleteSpy,
      transaction: txSpy,
    } as never);

    try {
      const controller = new OrdersController({ notifyOrderParties: vi.fn() } as never);
      const quote = await controller.quoteOrder(customerIdentity, {
        storeId: 'store-1',
        addressId: 'addr-1',
        offerCode: 'SAVE10',
      });

      // 2 * 150 = 300; 10% off = 30; discounted = 270; tax = 13.50
      expect(quote.currency).toBe('INR');
      expect(quote.subtotal).toBe(300);
      expect(quote.discountAmount).toBe(30);
      expect(quote.taxAmount).toBe(13.5);
      expect(quote.deliveryFee).toBeGreaterThanOrEqual(25);
      expect(quote.totalAmount).toBe(270 + quote.deliveryFee + 13.5);
      expect(quote.appliedOfferCode).toBe('SAVE10');
      expect(offerQueryCount).toBeGreaterThanOrEqual(1);

      expect(insertSpy).not.toHaveBeenCalled();
      expect(updateSpy).not.toHaveBeenCalled();
      expect(deleteSpy).not.toHaveBeenCalled();
      expect(txSpy).not.toHaveBeenCalled();
    } finally {
      dbSpy.mockRestore();
    }
  });

  it('rejects client-supplied items that do not match the persisted cart', async () => {
    const dbSpy = vi.spyOn(database, 'getDb').mockReturnValue({
      select: () => ({
        from: (table: unknown) => {
          if (table === database.cartItems) {
            return {
              innerJoin: () => ({
                leftJoin: () => ({
                  where: async () => [
                    {
                      id: 'ci-1',
                      catalogItemId: 'cat-1',
                      variantId: null,
                      quantity: 2,
                      version: 1,
                      itemName: 'Biryani',
                      basePrice: '150.00',
                      itemStoreId: 'store-1',
                      itemIsAvailable: true,
                      variantCatalogItemId: null,
                      variantPrice: null,
                      variantIsAvailable: null,
                    },
                  ],
                }),
              }),
            };
          }
          return {
            where: () => ({
              limit: async () => {
                if (table === database.stores) {
                  return [
                    {
                      id: 'store-1',
                      isOpen: true,
                      verificationStatus: 'approved',
                      serviceRadiusKm: 10,
                    },
                  ];
                }
                if (table === database.storeLocations) {
                  return [{ storeId: 'store-1', latitude: 12.9716, longitude: 77.5946 }];
                }
                if (table === database.customerAddresses) {
                  return [
                    { id: 'addr-1', customerId: 'cust-1', latitude: 12.972, longitude: 77.595 },
                  ];
                }
                if (table === database.shoppingCarts) {
                  return [{ id: 'cart-1', customerId: 'cust-1', storeId: 'store-1' }];
                }
                return [];
              },
            }),
          };
        },
      }),
    } as never);

    try {
      const controller = new OrdersController({ notifyOrderParties: vi.fn() } as never);
      await expect(
        controller.quoteOrder(customerIdentity, {
          storeId: 'store-1',
          addressId: 'addr-1',
          items: [{ catalogItemId: 'cat-1', quantity: 99 }],
        }),
      ).rejects.toThrow('Submitted items do not match your active cart');
    } finally {
      dbSpy.mockRestore();
    }
  });

  it('returns 409 PRICE_CHANGED with zero mutations when catalog price changes between quote and createOrder, and succeeds after explicit acceptance', async () => {
    const envSpy = vi.spyOn(envModule, 'getServerEnv').mockReturnValue({
      NODE_ENV: 'test',
      PAYMENT_PROVIDER: 'mock',
    } as never);
    const paymentSpy = vi.spyOn(paymentsModule, 'createMockOrProviderPaymentIntent');

    const txSpy = vi.fn();
    const makePriceDb = (basePrice: string, withTx = false) => ({
      select: () => ({
        from: (table: unknown) => {
          if (table === database.cartItems) {
            return {
              innerJoin: () => ({
                leftJoin: () => ({
                  where: async () => [
                    {
                      id: 'ci-1',
                      catalogItemId: 'cat-1',
                      variantId: null,
                      quantity: 2,
                      version: 1,
                      itemName: 'Dosa',
                      basePrice,
                      itemStoreId: 'store-1',
                      itemIsAvailable: true,
                      variantCatalogItemId: null,
                      variantPrice: null,
                      variantIsAvailable: null,
                    },
                  ],
                }),
              }),
            };
          }
          return {
            where: () => ({
              limit: async () => {
                if (table === database.orders) return [];
                if (table === database.stores) {
                  return [
                    {
                      id: 'store-1',
                      merchantAccountId: 'merch-1',
                      name: 'Alpha Foods',
                      isOpen: true,
                      verificationStatus: 'approved',
                      serviceRadiusKm: 10,
                    },
                  ];
                }
                if (table === database.storeLocations) {
                  return [{ storeId: 'store-1', latitude: 12.9716, longitude: 77.5946 }];
                }
                if (table === database.customerAddresses) {
                  return [
                    {
                      id: 'addr-1',
                      customerId: 'cust-1',
                      label: 'Home',
                      addressLine1: '12 Main Rd',
                      city: 'Bengaluru',
                      state: 'KA',
                      postalCode: '560001',
                      latitude: 12.972,
                      longitude: 77.595,
                    },
                  ];
                }
                if (table === database.shoppingCarts) {
                  return [{ id: 'cart-1', customerId: 'cust-1', storeId: 'store-1' }];
                }
                return [];
              },
            }),
          };
        },
      }),
      transaction: withTx
        ? async (cb: (tx: unknown) => Promise<unknown>) =>
            cb({
              execute: async () => [],
              select: () => ({
                from: () => ({
                  where: () =>
                    Object.assign(Promise.resolve([]), { limit: async () => [{ id: 'inv-1' }] }),
                }),
              }),
              update: (table: unknown) => ({
                set: (vals: unknown) => ({
                  where: () =>
                    Object.assign(Promise.resolve([]), {
                      returning: async () =>
                        table === database.orders
                          ? [{ id: 'ord-accepted-1', totalAmount: '340.00', ...(vals as object) }]
                          : [{ id: 'inv-1' }],
                    }),
                }),
              }),
              insert: () => ({
                values: (vals: unknown) =>
                  Object.assign(Promise.resolve([vals]), {
                    returning: async () => [{ id: 'ord-accepted-1', ...(vals as object) }],
                    onConflictDoNothing: () => ({ returning: async () => [] }),
                  }),
              }),
              delete: () => ({ where: async () => [] }),
            })
        : txSpy,
    });

    // 1. Price changed from 100.00 (quoted total = 235.00) to 150.00 (new total = 340.00)
    const dbSpy1 = vi
      .spyOn(database, 'getDb')
      .mockReturnValue(makePriceDb('150.00', false) as never);
    let refreshedTotal = 0;
    try {
      const controller = new OrdersController({ notifyOrderParties: vi.fn() } as never);
      await controller
        .createOrder(customerIdentity, {
          storeId: 'store-1',
          addressId: 'addr-1',
          orderType: 'food',
          paymentMethod: 'online',
          expectedTotalAmount: 235,
          idempotencyKey: 'idem_price_chg_1',
        })
        .then(() => {
          throw new Error('Expected ConflictException');
        })
        .catch(
          (err: {
            getStatus?: () => number;
            getResponse?: () => { code?: string; quote?: { totalAmount: number } };
          }) => {
            expect(err.getStatus?.()).toBe(409);
            const resp = err.getResponse?.();
            expect(resp?.code).toBe('PRICE_CHANGED');
            refreshedTotal = resp?.quote?.totalAmount ?? 0;
            expect(refreshedTotal).toBeGreaterThan(235);
          },
        );

      expect(txSpy).not.toHaveBeenCalled();
      expect(paymentSpy).not.toHaveBeenCalled();
    } finally {
      dbSpy1.mockRestore();
    }

    // 2. Retry with explicit acceptance of refreshedTotal succeeds
    const dbSpy2 = vi
      .spyOn(database, 'getDb')
      .mockReturnValue(makePriceDb('150.00', true) as never);
    try {
      const controller = new OrdersController({
        notifyOrderParties: vi.fn().mockResolvedValue(undefined),
      } as never);
      const created = await controller.createOrder(customerIdentity, {
        storeId: 'store-1',
        addressId: 'addr-1',
        orderType: 'food',
        paymentMethod: 'online',
        expectedTotalAmount: refreshedTotal,
        idempotencyKey: 'idem_price_chg_2',
      });
      expect(created).toMatchObject({ totalAmount: refreshedTotal.toFixed(2) });
      expect(paymentSpy).toHaveBeenCalledTimes(1);
    } finally {
      dbSpy2.mockRestore();
      paymentSpy.mockRestore();
      envSpy.mockRestore();
    }
  });

  it('createBundledOrder returns 409 PRICE_CHANGED with zero mutations when expectedTotalAmount mismatches recalculated bundle total', async () => {
    const txSpy = vi.fn();
    const dbSpy = vi.spyOn(database, 'getDb').mockReturnValue({
      select: () => ({
        from: (table: unknown) => {
          if (table === database.cartItems) {
            return {
              innerJoin: () => ({
                leftJoin: () => ({
                  where: async () => [
                    {
                      id: 'ci-1',
                      catalogItemId: 'cat-1',
                      variantId: null,
                      quantity: 2,
                      version: 1,
                      itemName: 'Biryani',
                      basePrice: '150.00',
                      itemStoreId: 'store-1',
                      itemIsAvailable: true,
                      variantCatalogItemId: null,
                      variantPrice: null,
                      variantIsAvailable: null,
                    },
                  ],
                }),
              }),
            };
          }
          return {
            where: () => ({
              limit: async () => {
                if (table === database.orderBundles) return [];
                if (table === database.customerAddresses) {
                  return [
                    { id: 'addr-1', customerId: 'cust-1', latitude: 12.978, longitude: 77.602 },
                  ];
                }
                if (table === database.stores) {
                  return [
                    {
                      id: 'store-1',
                      merchantAccountId: 'm1',
                      name: 'S1',
                      isOpen: true,
                      verificationStatus: 'approved',
                      serviceRadiusKm: 15,
                    },
                  ];
                }
                if (table === database.storeLocations) {
                  return [{ storeId: 'store-1', latitude: 12.9716, longitude: 77.5946 }];
                }
                if (table === database.shoppingCarts) {
                  return [{ id: 'cart-1', customerId: 'cust-1', storeId: 'store-1' }];
                }
                return [];
              },
            }),
          };
        },
      }),
      transaction: txSpy,
    } as never);

    try {
      const controller = new OrdersController({ notifyOrderParties: vi.fn() } as never);
      await controller
        .createBundledOrder(customerIdentity, {
          addressId: 'addr-1',
          paymentMethod: 'online',
          expectedTotalAmount: 100,
          idempotencyKey: 'idem_bnd_price_chg_1',
          stores: [
            { storeId: 'store-1', orderType: 'food' },
            { storeId: 'store-2', orderType: 'grocery' },
          ],
        })
        .then(() => {
          throw new Error('Expected ConflictException');
        })
        .catch((err: { getStatus?: () => number; getResponse?: () => { code?: string } }) => {
          expect(err.getStatus?.()).toBe(409);
          expect(err.getResponse?.()?.code).toBe('PRICE_CHANGED');
        });
      expect(txSpy).not.toHaveBeenCalled();
    } finally {
      dbSpy.mockRestore();
    }
  });

  it('rejects un-onboarded customer and unowned/missing address on quoteOrder', async () => {
    const controller = new OrdersController({ notifyOrderParties: vi.fn() } as never);
    await expect(
      controller.quoteOrder({ userId: 'u-1', customerProfile: null } as never, {
        storeId: 'store-1',
        addressId: 'addr-1',
      }),
    ).rejects.toThrow(BadRequestException);

    const dbSpy = vi.spyOn(database, 'getDb').mockReturnValue({
      select: () => ({
        from: (table: unknown) => ({
          where: () => ({
            limit: async () => {
              if (table === database.stores) {
                return [
                  {
                    id: 'store-1',
                    isOpen: true,
                    verificationStatus: 'approved',
                    serviceRadiusKm: 10,
                  },
                ];
              }
              if (table === database.storeLocations) {
                return [{ storeId: 'store-1', latitude: 12.9716, longitude: 77.5946 }];
              }
              return []; // address missing
            },
          }),
        }),
      }),
    } as never);

    try {
      await expect(
        controller.quoteOrder(customerIdentity, {
          storeId: 'store-1',
          addressId: 'addr-missing',
        }),
      ).rejects.toThrow('Delivery address not found');
    } finally {
      dbSpy.mockRestore();
    }
  });
});
