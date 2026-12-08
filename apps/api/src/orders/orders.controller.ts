import { ApiBearerAuth, ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  NotFoundException,
  Param,
  Patch,
  Post,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { DELIVERY_JOB_STATUSES, ORDER_STATUSES, type OrderStatus } from '@org/constants';
import {
  and,
  cartItems,
  catalogItems,
  customerAddresses,
  customerReviews,
  deliveryJobs,
  desc,
  eq,
  getDb,
  gte,
  inAppNotifications,
  inventory,
  inventoryMovements,
  lte,
  offers,
  orderItems,
  orderPayments,
  orders,
  orderStatusHistory,
  paymentTransactions,
  refunds,
  shoppingCarts,
  storeLocations,
  stores,
} from '@org/database';
import { assertOrderTransition } from '@org/domain';
import { getServerEnv } from '@org/env';
import {
  calculateCommissionBreakdown,
  createMockOrProviderPaymentIntent,
  verifyWebhookSignature,
} from '@org/payments';
import { assertCustomerOwnership, assertMerchantAccess } from '@org/permissions';
import type { AuthenticatedIdentity } from '@org/types';
import { generateOrderNumber, haversineDistanceKm, roundMoney, toMoneyString } from '@org/utils';
import {
  addToCartSchema,
  createOrderSchema,
  createRefundSchema,
  createReviewSchema,
  paymentWebhookSchema,
  updateCartItemSchema,
} from '@org/validation';
import { z } from 'zod';
import { AuthGuard, CurrentIdentity } from '../common/auth.guard';
import { ZodValidationPipe } from '../common/zod-validation.pipe';

const transitionOrderSchema = z.object({
  status: z.enum([
    ORDER_STATUSES.MERCHANT_ACCEPTED,
    ORDER_STATUSES.PREPARING,
    ORDER_STATUSES.READY_FOR_PICKUP,
    ORDER_STATUSES.CANCELLED,
  ]),
  reason: z.string().max(300).optional(),
});

@ApiTags('Orders')
@ApiBearerAuth()
@ApiCookieAuth('allgo.session_token')
@Controller()
@UseGuards(AuthGuard)
export class OrdersController {
  @Get('cart/:storeId')
  async getCart(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param('storeId') storeId: string,
  ) {
    if (!identity.customerProfile) {
      return { cart: null, items: [] };
    }
    const db = getDb();
    const [cart] = await db
      .select()
      .from(shoppingCarts)
      .where(
        and(
          eq(shoppingCarts.customerId, identity.customerProfile.id),
          eq(shoppingCarts.storeId, storeId),
        ),
      )
      .limit(1);

    if (!cart) {
      return { cart: null, items: [] };
    }

    const items = await db
      .select({
        id: cartItems.id,
        catalogItemId: cartItems.catalogItemId,
        quantity: cartItems.quantity,
        unitPrice: cartItems.unitPrice,
        notes: cartItems.notes,
        itemName: catalogItems.name,
      })
      .from(cartItems)
      .innerJoin(catalogItems, eq(cartItems.catalogItemId, catalogItems.id))
      .where(eq(cartItems.cartId, cart.id));

    return { cart, items };
  }

  @Post('cart/items')
  async addToCart(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Body(new ZodValidationPipe(addToCartSchema))
    body: z.infer<typeof addToCartSchema>,
  ) {
    if (!identity.customerProfile) {
      throw new BadRequestException('Complete customer onboarding first');
    }
    const customerId = identity.customerProfile.id;
    const db = getDb();

    const [item] = await db
      .select()
      .from(catalogItems)
      .where(
        and(
          eq(catalogItems.id, body.catalogItemId),
          eq(catalogItems.storeId, body.storeId),
          eq(catalogItems.isAvailable, true),
        ),
      )
      .limit(1);

    if (!item) {
      throw new NotFoundException('Catalog item not available in this store');
    }

    return db.transaction(async (tx) => {
      let [cart] = await tx
        .select()
        .from(shoppingCarts)
        .where(
          and(eq(shoppingCarts.customerId, customerId), eq(shoppingCarts.storeId, body.storeId)),
        )
        .limit(1);

      if (!cart) {
        [cart] = await tx
          .insert(shoppingCarts)
          .values({
            customerId,
            storeId: body.storeId,
          })
          .returning();
      }

      const [added] = await tx
        .insert(cartItems)
        .values({
          cartId: cart.id,
          catalogItemId: item.id,
          variantId: body.variantId ?? null,
          quantity: body.quantity,
          unitPrice: item.basePrice,
          notes: body.notes ?? null,
        })
        .returning();

      return { cart, item: added };
    });
  }

  @Post('orders')
  async createOrder(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Body(new ZodValidationPipe(createOrderSchema))
    body: z.infer<typeof createOrderSchema>,
  ) {
    if (!identity.customerProfile) {
      throw new BadRequestException('Complete customer onboarding first');
    }
    const customerId = identity.customerProfile.id;
    const db = getDb();
    const env = getServerEnv();

    // Idempotency check
    const [existingOrder] = await db
      .select()
      .from(orders)
      .where(eq(orders.idempotencyKey, body.idempotencyKey))
      .limit(1);

    if (existingOrder) {
      assertCustomerOwnership(identity, existingOrder.customerId);
      return existingOrder;
    }

    const [store] = await db.select().from(stores).where(eq(stores.id, body.storeId)).limit(1);

    if (!store) {
      throw new NotFoundException('Store not found');
    }

    const [storeLoc] = await db
      .select()
      .from(storeLocations)
      .where(eq(storeLocations.storeId, store.id))
      .limit(1);

    const [address] = await db
      .select()
      .from(customerAddresses)
      .where(
        and(eq(customerAddresses.id, body.addressId), eq(customerAddresses.customerId, customerId)),
      )
      .limit(1);

    if (!address) {
      throw new NotFoundException('Delivery address not found');
    }

    const [cart] = await db
      .select()
      .from(shoppingCarts)
      .where(and(eq(shoppingCarts.customerId, customerId), eq(shoppingCarts.storeId, store.id)))
      .limit(1);

    if (!cart) {
      throw new BadRequestException('Shopping cart is empty');
    }

    const itemsInCart = await db
      .select({
        id: cartItems.id,
        catalogItemId: cartItems.catalogItemId,
        variantId: cartItems.variantId,
        quantity: cartItems.quantity,
        itemName: catalogItems.name,
        basePrice: catalogItems.basePrice,
      })
      .from(cartItems)
      .innerJoin(catalogItems, eq(cartItems.catalogItemId, catalogItems.id))
      .where(eq(cartItems.cartId, cart.id));

    if (itemsInCart.length === 0) {
      throw new BadRequestException('Shopping cart is empty');
    }

    // Server-side price calculation: never trust client prices
    let subtotal = 0;
    const lineItems = itemsInCart.map((ci) => {
      const unitPrice = Number.parseFloat(ci.basePrice);
      const lineTotal = roundMoney(unitPrice * ci.quantity);
      subtotal = roundMoney(subtotal + lineTotal);
      return {
        id: ci.id,
        catalogItemId: ci.catalogItemId,
        variantId: ci.variantId,
        quantity: ci.quantity,
        itemName: ci.itemName,
        basePrice: ci.basePrice,
        unitPrice,
        lineTotal,
      };
    });

    const distanceKm = storeLoc
      ? haversineDistanceKm(
          { latitude: storeLoc.latitude, longitude: storeLoc.longitude },
          { latitude: address.latitude, longitude: address.longitude },
        )
      : 2;

    const deliveryFee = roundMoney(Math.max(25, distanceKm * 8));

    let discountAmount = 0;
    if (body.offerCode) {
      const now = new Date();
      const [offer] = await db
        .select()
        .from(offers)
        .where(
          and(
            eq(offers.storeId, store.id),
            eq(offers.code, body.offerCode),
            eq(offers.isActive, true),
            lte(offers.startsAt, now),
            gte(offers.endsAt, now),
          ),
        )
        .limit(1);

      if (!offer) {
        throw new BadRequestException('Invalid or expired offer code');
      }

      const minOrder = offer.minOrderAmount ? Number.parseFloat(offer.minOrderAmount) : 0;
      if (subtotal < minOrder) {
        throw new BadRequestException(
          `Minimum order amount of ${minOrder} required for this offer`,
        );
      }

      const discountVal = Number.parseFloat(offer.discountValue);
      discountAmount =
        offer.discountType === 'percentage'
          ? roundMoney(subtotal * (discountVal / 100))
          : roundMoney(Math.min(subtotal, discountVal));
    }

    const discountedSubtotal = roundMoney(Math.max(0, subtotal - discountAmount));
    const taxAmount = roundMoney(discountedSubtotal * 0.05);
    const totalAmount = roundMoney(discountedSubtotal + deliveryFee + taxAmount);
    const commission = calculateCommissionBreakdown(discountedSubtotal, 15);

    const paymentResult = await createMockOrProviderPaymentIntent(env.PAYMENT_PROVIDER, {
      amount: totalAmount,
      referenceId: body.storeId.slice(0, 8),
      idempotencyKey: body.idempotencyKey,
      customerUserId: identity.userId,
    });

    return db.transaction(async (tx) => {
      const [createdOrder] = await tx
        .insert(orders)
        .values({
          orderNumber: generateOrderNumber('ORD'),
          idempotencyKey: body.idempotencyKey,
          customerId,
          merchantAccountId: store.merchantAccountId,
          storeId: store.id,
          storeNameSnapshot: store.name,
          deliveryAddressId: address.id,
          deliveryAddressSnapshot: {
            label: address.label,
            addressLine1: address.addressLine1,
            city: address.city,
            state: address.state,
            postalCode: address.postalCode,
          },
          deliveryLatitude: address.latitude,
          deliveryLongitude: address.longitude,
          orderType: body.orderType,
          status:
            paymentResult.status === 'captured'
              ? ORDER_STATUSES.CONFIRMED
              : ORDER_STATUSES.PAYMENT_PENDING,
          paymentStatus: paymentResult.status,
          paymentMethod: body.paymentMethod,
          subtotal: toMoneyString(subtotal),
          deliveryFee: toMoneyString(deliveryFee),
          taxAmount: toMoneyString(taxAmount),
          discountAmount: toMoneyString(discountAmount),
          platformCommission: toMoneyString(commission.platformCommission),
          totalAmount: toMoneyString(totalAmount),
          notes: body.notes ?? null,
        })
        .returning();

      await tx.insert(orderItems).values(
        lineItems.map((li) => ({
          orderId: createdOrder.id,
          catalogItemId: li.catalogItemId,
          variantId: li.variantId,
          itemNameSnapshot: li.itemName,
          quantity: li.quantity,
          unitPrice: toMoneyString(li.unitPrice),
          lineTotal: toMoneyString(li.lineTotal),
        })),
      );

      await Promise.all(
        lineItems.map(async (li) => {
          const [inv] = await tx
            .select()
            .from(inventory)
            .where(eq(inventory.catalogItemId, li.catalogItemId))
            .limit(1);

          if (!inv) {
            return;
          }

          const available = inv.quantityOnHand - inv.reservedQuantity;
          if (available < li.quantity) {
            throw new BadRequestException(`Insufficient stock for ${li.itemName}`);
          }

          if (paymentResult.status === 'captured') {
            await tx
              .update(inventory)
              .set({ quantityOnHand: inv.quantityOnHand - li.quantity })
              .where(eq(inventory.id, inv.id));

            await tx.insert(inventoryMovements).values({
              inventoryId: inv.id,
              delta: -li.quantity,
              reason: 'order_deducted',
              referenceId: createdOrder.id,
            });
          } else {
            await tx
              .update(inventory)
              .set({ reservedQuantity: inv.reservedQuantity + li.quantity })
              .where(eq(inventory.id, inv.id));

            await tx.insert(inventoryMovements).values({
              inventoryId: inv.id,
              delta: -li.quantity,
              reason: 'order_reserved',
              referenceId: createdOrder.id,
            });
          }
        }),
      );

      await tx.insert(orderStatusHistory).values({
        orderId: createdOrder.id,
        fromStatus: null,
        toStatus: createdOrder.status,
        changedByUserId: identity.userId,
      });

      const [orderPayment] = await tx
        .insert(orderPayments)
        .values({
          orderId: createdOrder.id,
          provider: paymentResult.provider,
          paymentMethod: body.paymentMethod,
          amount: toMoneyString(totalAmount),
          status: paymentResult.status,
          idempotencyKey: body.idempotencyKey,
        })
        .returning();

      await tx.insert(paymentTransactions).values({
        orderPaymentId: orderPayment.id,
        provider: paymentResult.provider,
        providerTransactionId: paymentResult.providerTransactionId,
        transactionType: 'charge',
        amount: toMoneyString(totalAmount),
        status: paymentResult.status,
      });

      // Clear cart after successful order creation
      await tx.delete(cartItems).where(eq(cartItems.cartId, cart.id));

      await tx.insert(inAppNotifications).values({
        userId: identity.userId,
        appId: 'customer',
        title: `Order ${createdOrder.orderNumber} placed`,
        body: `Your order at ${store.name} has been confirmed.`,
        eventType: 'order.created',
      });

      return createdOrder;
    });
  }

  @Get('orders/mine')
  async listCustomerOrders(@CurrentIdentity() identity: AuthenticatedIdentity) {
    if (!identity.customerProfile) {
      return [];
    }
    const db = getDb();
    return db
      .select()
      .from(orders)
      .where(eq(orders.customerId, identity.customerProfile.id))
      .orderBy(desc(orders.createdAt))
      .limit(50);
  }

  @Get('orders/store/:storeId')
  async listStoreOrders(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param('storeId') storeId: string,
  ) {
    const db = getDb();
    const [store] = await db.select().from(stores).where(eq(stores.id, storeId)).limit(1);

    if (!store) {
      throw new NotFoundException('Store not found');
    }

    assertMerchantAccess(identity, store.merchantAccountId, 'orders:read', {
      storeId: store.id,
    });

    return db
      .select()
      .from(orders)
      .where(eq(orders.storeId, storeId))
      .orderBy(desc(orders.createdAt))
      .limit(50);
  }

  @Patch('orders/:orderId/status')
  async transitionOrderStatus(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param('orderId') orderId: string,
    @Body(new ZodValidationPipe(transitionOrderSchema))
    body: z.infer<typeof transitionOrderSchema>,
  ) {
    const db = getDb();
    const [order] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);

    if (!order) {
      throw new NotFoundException('Order not found');
    }

    assertMerchantAccess(identity, order.merchantAccountId, 'orders:fulfill', {
      storeId: order.storeId,
    });

    assertOrderTransition(order.status as OrderStatus, body.status);

    return db.transaction(async (tx) => {
      const [updated] = await tx
        .update(orders)
        .set({ status: body.status })
        .where(eq(orders.id, order.id))
        .returning();

      await tx.insert(orderStatusHistory).values({
        orderId: order.id,
        fromStatus: order.status,
        toStatus: body.status,
        changedByUserId: identity.userId,
        reason: body.reason ?? null,
      });

      if (body.status === ORDER_STATUSES.READY_FOR_PICKUP) {
        const [storeLoc] = await tx
          .select()
          .from(storeLocations)
          .where(eq(storeLocations.storeId, order.storeId))
          .limit(1);

        const pickupLat = storeLoc?.latitude ?? order.deliveryLatitude;
        const pickupLon = storeLoc?.longitude ?? order.deliveryLongitude;
        const distKm = haversineDistanceKm(
          { latitude: pickupLat, longitude: pickupLon },
          { latitude: order.deliveryLatitude, longitude: order.deliveryLongitude },
        );

        await tx
          .insert(deliveryJobs)
          .values({
            orderId: order.id,
            status: DELIVERY_JOB_STATUSES.PENDING_ASSIGNMENT,
            pickupLatitude: pickupLat,
            pickupLongitude: pickupLon,
            dropoffLatitude: order.deliveryLatitude,
            dropoffLongitude: order.deliveryLongitude,
            estimatedDistanceKm: distKm,
            payoutAmount: toMoneyString(Math.max(20, distKm * 7)),
          })
          .onConflictDoNothing();
      }

      return updated;
    });
  }

  @Patch('cart/items/:itemId')
  async updateCartItem(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param('itemId') itemId: string,
    @Body(new ZodValidationPipe(updateCartItemSchema))
    body: z.infer<typeof updateCartItemSchema>,
  ) {
    const db = getDb();
    const [existing] = await db
      .select({
        id: cartItems.id,
        cartId: cartItems.cartId,
        customerId: shoppingCarts.customerId,
      })
      .from(cartItems)
      .innerJoin(shoppingCarts, eq(cartItems.cartId, shoppingCarts.id))
      .where(eq(cartItems.id, itemId))
      .limit(1);

    if (!existing) {
      throw new NotFoundException('Cart item not found');
    }

    assertCustomerOwnership(identity, existing.customerId);

    const [updated] = await db
      .update(cartItems)
      .set({
        quantity: body.quantity,
        notes: body.notes ?? null,
      })
      .where(eq(cartItems.id, itemId))
      .returning();

    return updated;
  }

  @Delete('cart/items/:itemId')
  async removeCartItem(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param('itemId') itemId: string,
  ) {
    const db = getDb();
    const [existing] = await db
      .select({
        id: cartItems.id,
        customerId: shoppingCarts.customerId,
      })
      .from(cartItems)
      .innerJoin(shoppingCarts, eq(cartItems.cartId, shoppingCarts.id))
      .where(eq(cartItems.id, itemId))
      .limit(1);

    if (!existing) {
      throw new NotFoundException('Cart item not found');
    }

    assertCustomerOwnership(identity, existing.customerId);

    await db.delete(cartItems).where(eq(cartItems.id, itemId));
    return { removed: true };
  }

  @Post('orders/:orderId/refund')
  async refundOrder(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param('orderId') orderId: string,
    @Body(new ZodValidationPipe(createRefundSchema))
    body: z.infer<typeof createRefundSchema>,
  ) {
    const db = getDb();
    const [order] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);

    if (!order) {
      throw new NotFoundException('Order not found');
    }

    assertMerchantAccess(identity, order.merchantAccountId, 'orders:refund', {
      storeId: order.storeId,
    });

    const total = Number.parseFloat(order.totalAmount);
    if (body.amount > total) {
      throw new BadRequestException('Refund amount exceeds order total');
    }

    return db.transaction(async (tx) => {
      const [payment] = await tx
        .select()
        .from(orderPayments)
        .where(eq(orderPayments.orderId, order.id))
        .limit(1);

      const [refund] = await tx
        .insert(refunds)
        .values({
          orderId: order.id,
          orderPaymentId: payment?.id ?? null,
          amount: toMoneyString(body.amount),
          reason: body.reason,
          status: 'processed',
          processedByUserId: identity.userId,
        })
        .returning();

      if (body.amount >= total) {
        await tx.update(orders).set({ paymentStatus: 'refunded' }).where(eq(orders.id, order.id));
      }

      if (payment) {
        await tx.insert(paymentTransactions).values({
          orderPaymentId: payment.id,
          provider: payment.provider,
          providerTransactionId: `ref_${refund.id}`,
          transactionType: 'refund',
          amount: toMoneyString(body.amount),
          status: 'refunded',
        });
      }

      return refund;
    });
  }

  @Post('orders/:orderId/review')
  async reviewOrder(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param('orderId') orderId: string,
    @Body(new ZodValidationPipe(createReviewSchema))
    body: z.infer<typeof createReviewSchema>,
  ) {
    const db = getDb();
    const [order] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);

    if (!order) {
      throw new NotFoundException('Order not found');
    }

    assertCustomerOwnership(identity, order.customerId);

    const [review] = await db
      .insert(customerReviews)
      .values({
        customerId: order.customerId,
        storeId: order.storeId,
        orderId: order.id,
        rating: body.rating,
        comment: body.comment ?? null,
      })
      .returning();

    return review;
  }
}

@ApiTags('Payments')
@Controller('payments')
export class PaymentsWebhookController {
  @Post('webhook/:provider')
  async handleWebhook(
    @Param('provider') provider: string,
    @Headers('x-webhook-signature') signature: string | undefined,
    @Req() req: { rawBody?: Buffer },
    @Body(new ZodValidationPipe(paymentWebhookSchema))
    body: z.infer<typeof paymentWebhookSchema>,
  ) {
    const env = getServerEnv();
    const secret = env.PAYMENT_WEBHOOK_SECRET ?? 'allgo-dev-webhook-secret';
    const rawPayload = req.rawBody ? req.rawBody.toString('utf8') : JSON.stringify(body);

    if (!signature || !verifyWebhookSignature(rawPayload, signature, secret)) {
      throw new UnauthorizedException('Invalid webhook signature');
    }

    const db = getDb();
    if (body.orderId) {
      await db
        .update(orders)
        .set({
          paymentStatus: body.status,
          status: body.status === 'captured' ? ORDER_STATUSES.CONFIRMED : undefined,
        })
        .where(eq(orders.id, body.orderId));
    }

    await db
      .insert(paymentTransactions)
      .values({
        provider,
        providerTransactionId: body.providerTransactionId,
        transactionType: body.status === 'refunded' ? 'refund' : 'charge',
        amount: toMoneyString(body.amount ?? 0),
        status: body.status,
        rawPayload: body.rawPayload ?? null,
      })
      .onConflictDoNothing();

    return { received: true };
  }
}
