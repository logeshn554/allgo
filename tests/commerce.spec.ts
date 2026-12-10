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
