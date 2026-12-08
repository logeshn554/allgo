import { describe, expect, it } from 'vitest';
import { UnauthorizedException } from '@nestjs/common';
import {
  addProductImageSchema,
  createCatalogCategorySchema,
  createMenuSchema,
  createOfferSchema,
  createProductVariantSchema,
  createPromotionSchema,
  createRefundSchema,
  createReviewSchema,
  paymentWebhookSchema,
  updateCartItemSchema,
  updateCatalogItemSchema,
} from '@org/validation';
import { PaymentsWebhookController } from '../apps/api/src/orders/orders.controller';

describe('Commerce validation schemas', () => {
  it('validates cart item update', () => {
    expect(updateCartItemSchema.parse({ quantity: 3, notes: 'No onions' })).toEqual({
      quantity: 3,
      notes: 'No onions',
    });
    expect(() => updateCartItemSchema.parse({ quantity: 0 })).toThrow();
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
});
