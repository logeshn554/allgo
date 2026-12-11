import { ApiBearerAuth, ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Headers,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import {
  APP_IDS,
  DEFAULT_CURRENCY,
  DELIVERY_JOB_STATUSES,
  type DeliveryJobStatus,
  PARCEL_SIZES,
  DELIVERY_STOP_STATUSES,
  DELIVERY_STOP_TYPES,
  MAX_BUNDLE_DISTANCE_KM,
  ORDER_STATUSES,
  type OrderStatus,
} from '@org/constants';
import {
  and,
  cartItems,
  catalogItems,
  customerAddresses,
  customerReviews,
  deliveryJobs,
  deliveryStops,
  deliveryTrackingEvents,
  desc,
  eq,
  getDb,
  gte,
  inArray,
  inAppNotifications,
  inventory,
  inventoryMovements,
  isNull,
  lte,
  mobilityPartnerProfiles,
  ne,
  offerRedemptions,
  offers,
  orderBundles,
  orderItems,
  orderPayments,
  orders,
  orderStatusHistory,
  partnerAvailability,
  partnerVehicles,
  paymentTransactions,
  productVariants,
  refunds,
  shoppingCarts,
  sql,
  storeLocations,
  stores,
  user,
} from '@org/database';
import {
  assertOrderTransition,
  calculateBundleOrderPricing,
  canTransitionDeliveryJob,
} from '@org/domain';
import { getServerEnv } from '@org/env';
import {
  UnsupportedPaymentProviderError,
  calculateCommissionBreakdown,
  createMockOrProviderPaymentIntent,
  verifyWebhookSignature,
} from '@org/payments';
import { assertCustomerOwnership, assertMerchantAccess } from '@org/permissions';
import type { AuthenticatedIdentity } from '@org/types';
import { generateOrderNumber, haversineDistanceKm, roundMoney, toMoneyString } from '@org/utils';
import {
  addToCartSchema,
  createBundleOrderSchema,
  createOrderSchema,
  createRefundSchema,
  createReviewSchema,
  paymentWebhookSchema,
  quoteBundleOrderSchema,
  updateCartItemSchema,
} from '@org/validation';
import { z } from 'zod';
import { AuthGuard, CurrentIdentity } from '../common/auth.guard';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { RealtimeService } from '../notifications/realtime.service';

export async function assertOfferRedemptionLimits(
  dbOrTx: Pick<ReturnType<typeof getDb>, 'select'>,
  offer: {
    id: string;
    maxRedemptions: number | null;
    maxRedemptionsPerCustomer: number | null;
  },
  customerId: string,
): Promise<void> {
  if (offer.maxRedemptions !== null) {
    const allRedemptions = await dbOrTx
      .select({ id: offerRedemptions.id })
      .from(offerRedemptions)
      .where(eq(offerRedemptions.offerId, offer.id));
    if (allRedemptions.length >= offer.maxRedemptions) {
      throw new BadRequestException('Offer redemption limit reached');
    }
  }
  if (offer.maxRedemptionsPerCustomer !== null) {
    const customerRedemptions = await dbOrTx
      .select({ id: offerRedemptions.id })
      .from(offerRedemptions)
      .where(
        and(eq(offerRedemptions.offerId, offer.id), eq(offerRedemptions.customerId, customerId)),
      );
    if (customerRedemptions.length >= offer.maxRedemptionsPerCustomer) {
      throw new BadRequestException('Per-customer offer redemption limit reached');
    }
  }
}

export function scopeIdempotencyKey(customerId: string, key: string): string {
  return `${customerId}:${key}`;
}

export function isUniqueViolation(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const candidate = err as { code?: unknown; cause?: { code?: unknown } };
  return candidate.code === '23505' || candidate.cause?.code === '23505';
}

export async function loadBundleReplayResult(
  db: ReturnType<typeof getDb>,
  bundle: typeof orderBundles.$inferSelect,
) {
  const bundleOrders = await db.select().from(orders).where(eq(orders.bundleId, bundle.id));
  const [deliveryJob] = await db
    .select()
    .from(deliveryJobs)
    .where(eq(deliveryJobs.bundleId, bundle.id))
    .limit(1);
  return {
    bundle,
    orders: bundleOrders,
    deliveryJob: deliveryJob ?? null,
  };
}

export function validateStoreForOrder(
  store: {
    name: string;
    isOpen: boolean;
    verificationStatus: string;
    serviceRadiusKm: number;
  },
  storeLoc: { latitude: number; longitude: number } | undefined,
  address: { latitude: number; longitude: number },
): number {
  if (store.verificationStatus !== 'approved') {
    throw new BadRequestException(`Store ${store.name} is not approved for orders`);
  }
  if (!store.isOpen) {
    throw new BadRequestException(`Store ${store.name} is currently closed`);
  }
  if (!storeLoc) {
    return 2;
  }
  const distanceKm = haversineDistanceKm(
    { latitude: storeLoc.latitude, longitude: storeLoc.longitude },
    { latitude: address.latitude, longitude: address.longitude },
  );
  if (distanceKm > store.serviceRadiusKm) {
    throw new BadRequestException(
      `Delivery address is outside ${store.name} service radius (${store.serviceRadiusKm} km)`,
    );
  }
  return distanceKm;
}

export function buildValidatedOrderLineItems(
  storeId: string,
  itemsInCart: Array<{
    id: string;
    catalogItemId: string;
    variantId: string | null;
    quantity: number;
    version?: number;
    itemName: string;
    basePrice: string;
    itemStoreId: string;
    itemIsAvailable: boolean;
    variantCatalogItemId: string | null;
    variantPrice: string | null;
    variantIsAvailable: boolean | null;
  }>,
) {
  let subtotal = 0;
  const lineItems = itemsInCart.map((ci) => {
    if (ci.itemStoreId !== storeId) {
      throw new BadRequestException(`Item ${ci.itemName} does not belong to this store`);
    }
    if (!ci.itemIsAvailable) {
      throw new BadRequestException(`Item ${ci.itemName} is currently unavailable`);
    }
    if (ci.variantId) {
      if (ci.variantCatalogItemId !== ci.catalogItemId) {
        throw new BadRequestException(`Selected variant does not belong to ${ci.itemName}`);
      }
      if (ci.variantIsAvailable === false) {
        throw new BadRequestException(`Selected variant for ${ci.itemName} is unavailable`);
      }
    }
    const unitPrice = Number.parseFloat(
      ci.variantId && ci.variantPrice ? ci.variantPrice : ci.basePrice,
    );
    const lineTotal = roundMoney(unitPrice * ci.quantity);
    subtotal = roundMoney(subtotal + lineTotal);
    return {
      id: ci.id,
      catalogItemId: ci.catalogItemId,
      variantId: ci.variantId,
      quantity: ci.quantity,
      version: ci.version ?? 1,
      itemName: ci.itemName,
      basePrice: ci.basePrice,
      unitPrice,
      lineTotal,
    };
  });
  return { lineItems, subtotal };
}

type ReservedStockItem = {
  inventoryId: string;
  catalogItemId: string;
  quantity: number;
};

export async function releaseReservedStock(
  db: Pick<ReturnType<typeof getDb>, 'update'>,
  reserved: ReservedStockItem[],
) {
  for (const item of reserved) {
    // oxlint-disable-next-line eslint/no-await-in-loop
    await db
      .update(inventory)
      .set({
        reservedQuantity: sql`GREATEST(0, ${inventory.reservedQuantity} - ${item.quantity})`,
      })
      .where(eq(inventory.id, item.inventoryId));
  }
}

export async function reserveStockSequentially(
  db: Pick<ReturnType<typeof getDb>, 'select' | 'update'>,
  items: Array<{ catalogItemId: string; quantity: number; itemName: string }>,
): Promise<ReservedStockItem[]> {
  const reserved: ReservedStockItem[] = [];
  try {
    for (const li of items) {
      // oxlint-disable-next-line eslint/no-await-in-loop
      const [updated] = await db
        .update(inventory)
        .set({
          reservedQuantity: sql`${inventory.reservedQuantity} + ${li.quantity}`,
        })
        .where(
          and(
            eq(inventory.catalogItemId, li.catalogItemId),
            sql`${inventory.quantityOnHand} - ${inventory.reservedQuantity} >= ${li.quantity}`,
          ),
        )
        .returning();

      if (updated) {
        reserved.push({
          inventoryId: updated.id,
          catalogItemId: li.catalogItemId,
          quantity: li.quantity,
        });
        continue;
      }

      // oxlint-disable-next-line eslint/no-await-in-loop
      const [existing] = await db
        .select({ id: inventory.id })
        .from(inventory)
        .where(eq(inventory.catalogItemId, li.catalogItemId))
        .limit(1);

      if (existing) {
        throw new BadRequestException(`Insufficient stock for ${li.itemName}`);
      }
    }
    return reserved;
  } catch (err) {
    await releaseReservedStock(db, reserved);
    throw err;
  }
}

async function finalizeReservedStockInTx(
  tx: Parameters<Parameters<ReturnType<typeof getDb>['transaction']>[0]>[0],
  reserved: ReservedStockItem[],
  orderId: string,
  paymentCaptured: boolean,
) {
  for (const res of reserved) {
    if (paymentCaptured) {
      // oxlint-disable-next-line eslint/no-await-in-loop
      await tx
        .update(inventory)
        .set({
          quantityOnHand: sql`GREATEST(0, ${inventory.quantityOnHand} - ${res.quantity})`,
          reservedQuantity: sql`GREATEST(0, ${inventory.reservedQuantity} - ${res.quantity})`,
        })
        .where(eq(inventory.id, res.inventoryId));

      // oxlint-disable-next-line eslint/no-await-in-loop
      await tx.insert(inventoryMovements).values({
        inventoryId: res.inventoryId,
        delta: -res.quantity,
        reason: 'order_deducted',
        referenceId: orderId,
      });
    } else {
      // oxlint-disable-next-line eslint/no-await-in-loop
      await tx.insert(inventoryMovements).values({
        inventoryId: res.inventoryId,
        delta: -res.quantity,
        reason: 'order_reserved',
        referenceId: orderId,
      });
    }
  }
}

async function restockOrReleaseOrderInventoryInTx(
  tx: Parameters<Parameters<ReturnType<typeof getDb>['transaction']>[0]>[0],
  orderId: string,
  wasCaptured: boolean,
) {
  const items = await tx.select().from(orderItems).where(eq(orderItems.orderId, orderId));
  for (const oi of items) {
    if (!oi.catalogItemId) continue;
    // oxlint-disable-next-line eslint/no-await-in-loop
    const [inv] = await tx
      .select()
      .from(inventory)
      .where(eq(inventory.catalogItemId, oi.catalogItemId))
      .limit(1);
    if (!inv) continue;

    if (wasCaptured) {
      // oxlint-disable-next-line eslint/no-await-in-loop
      await tx
        .update(inventory)
        .set({
          quantityOnHand: sql`${inventory.quantityOnHand} + ${oi.quantity}`,
        })
        .where(eq(inventory.id, inv.id));
      // oxlint-disable-next-line eslint/no-await-in-loop
      await tx.insert(inventoryMovements).values({
        inventoryId: inv.id,
        delta: oi.quantity,
        reason: 'order_restocked',
        referenceId: orderId,
      });
    } else {
      // oxlint-disable-next-line eslint/no-await-in-loop
      await tx
        .update(inventory)
        .set({
          reservedQuantity: sql`GREATEST(0, ${inventory.reservedQuantity} - ${oi.quantity})`,
        })
        .where(eq(inventory.id, inv.id));
      // oxlint-disable-next-line eslint/no-await-in-loop
      await tx.insert(inventoryMovements).values({
        inventoryId: inv.id,
        delta: oi.quantity,
        reason: 'order_released',
        referenceId: orderId,
      });
    }
  }
}

async function deductCapturedInventoryInTx(
  tx: Parameters<Parameters<ReturnType<typeof getDb>['transaction']>[0]>[0],
  orderIds: string[],
) {
  for (const targetOrderId of orderIds) {
    // oxlint-disable-next-line eslint/no-await-in-loop
    const items = await tx.select().from(orderItems).where(eq(orderItems.orderId, targetOrderId));
    for (const oi of items) {
      if (!oi.catalogItemId) continue;
      // oxlint-disable-next-line eslint/no-await-in-loop
      const [inv] = await tx
        .select()
        .from(inventory)
        .where(eq(inventory.catalogItemId, oi.catalogItemId))
        .limit(1);
      if (!inv) continue;
      // oxlint-disable-next-line eslint/no-await-in-loop
      await tx
        .update(inventory)
        .set({
          quantityOnHand: sql`GREATEST(0, ${inventory.quantityOnHand} - ${oi.quantity})`,
          reservedQuantity: sql`GREATEST(0, ${inventory.reservedQuantity} - ${oi.quantity})`,
        })
        .where(eq(inventory.id, inv.id));
      // oxlint-disable-next-line eslint/no-await-in-loop
      await tx.insert(inventoryMovements).values({
        inventoryId: inv.id,
        delta: -oi.quantity,
        reason: 'order_deducted',
        referenceId: targetOrderId,
      });
    }
  }
}

async function lockOfferInTx(
  tx: Parameters<Parameters<ReturnType<typeof getDb>['transaction']>[0]>[0],
  offerId: string,
) {
  await lockEntityInTx(tx, offerId);
}

async function lockEntityInTx(
  tx: Parameters<Parameters<ReturnType<typeof getDb>['transaction']>[0]>[0],
  entityId: string,
) {
  const txWithExec = tx as { execute?: (query: unknown) => Promise<unknown> };
  if (typeof txWithExec.execute === 'function') {
    await txWithExec.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${entityId}))`);
  }
}

const PENDING_PAYMENT_TTL_MS = 15 * 60 * 1000;
const INITIATING_STALE_MS = 2 * 60 * 1000;

function calculateSingleOrderPricing(subtotal: number, distanceKm: number, discountAmount: number) {
  const deliveryFee = roundMoney(Math.max(25, distanceKm * 8));
  const discountedSubtotal = roundMoney(Math.max(0, subtotal - discountAmount));
  const taxAmount = roundMoney(discountedSubtotal * 0.05);
  const totalAmount = roundMoney(discountedSubtotal + deliveryFee + taxAmount);
  return { subtotal, deliveryFee, discountAmount, discountedSubtotal, taxAmount, totalAmount };
}

class DefinitePaymentFailureException extends BadRequestException {}

function isDefiniteProviderFailure(err: unknown): boolean {
  if (
    err instanceof UnsupportedPaymentProviderError ||
    err instanceof DefinitePaymentFailureException
  ) {
    return true;
  }
  return err instanceof Error && err.message === 'Payment amount cannot be negative';
}

function isReconciliationRequiredTx(txRow: {
  status: string;
  rawPayload?: Record<string, unknown> | null;
}): boolean {
  return (
    txRow.status === 'pending' &&
    Boolean(txRow.rawPayload && txRow.rawPayload['reconciliationRequired'] === true)
  );
}

function isStaleInitiatingTx(txRow: { status: string; createdAt?: Date | string | null }): boolean {
  if (txRow.status !== 'initiating') return false;
  if (!txRow.createdAt) return true;
  const createdMs =
    txRow.createdAt instanceof Date ? txRow.createdAt.getTime() : Date.parse(txRow.createdAt);
  return !Number.isFinite(createdMs) || Date.now() - createdMs >= INITIATING_STALE_MS;
}

function isRecoverablePendingTx(txRow: {
  status: string;
  rawPayload?: Record<string, unknown> | null;
  createdAt?: Date | string | null;
}): boolean {
  if (txRow.status !== 'pending' && txRow.status !== 'authorized') {
    return false;
  }
  const payload = txRow.rawPayload;
  if (!payload || payload['recoverable'] !== true) {
    return false;
  }
  if (!txRow.createdAt) {
    return false;
  }
  const createdMs =
    txRow.createdAt instanceof Date ? txRow.createdAt.getTime() : Date.parse(txRow.createdAt);
  return Number.isFinite(createdMs) && Date.now() - createdMs < PENDING_PAYMENT_TTL_MS;
}

async function clearSubmittedOrderCartLinesInTx(
  tx: Parameters<Parameters<ReturnType<typeof getDb>['transaction']>[0]>[0],
  _customerId: string,
  targetOrders: Array<{ id: string; storeId: string }>,
) {
  for (const target of targetOrders) {
    // oxlint-disable-next-line eslint/no-await-in-loop
    const submittedLines = await tx
      .select({
        sourceCartItemId: orderItems.sourceCartItemId,
        sourceCartItemVersion: orderItems.sourceCartItemVersion,
      })
      .from(orderItems)
      .where(eq(orderItems.orderId, target.id));

    for (const sub of submittedLines) {
      if (
        !sub.sourceCartItemId ||
        sub.sourceCartItemVersion === null ||
        sub.sourceCartItemVersion === undefined
      ) {
        continue;
      }
      // oxlint-disable-next-line eslint/no-await-in-loop
      await tx
        .delete(cartItems)
        .where(
          and(
            eq(cartItems.id, sub.sourceCartItemId),
            eq(cartItems.version, sub.sourceCartItemVersion),
          ),
        );
    }
  }
}

async function resolveOrderPaymentTarget(
  dbOrTx: Pick<ReturnType<typeof getDb>, 'select'>,
  order: typeof orders.$inferSelect,
): Promise<{
  targetOrders: Array<typeof orders.$inferSelect>;
  bundle: typeof orderBundles.$inferSelect | null;
  orderPayment: typeof orderPayments.$inferSelect | null;
}> {
  if (!order.bundleId) {
    const [payment] = await dbOrTx
      .select()
      .from(orderPayments)
      .where(eq(orderPayments.orderId, order.id))
      .limit(1);
    return {
      targetOrders: [order],
      bundle: null,
      orderPayment: payment ?? null,
    };
  }

  const [bundle] = await dbOrTx
    .select()
    .from(orderBundles)
    .where(eq(orderBundles.id, order.bundleId))
    .limit(1);
  const siblingOrders = await dbOrTx
    .select()
    .from(orders)
    .where(eq(orders.bundleId, order.bundleId));
  const targetOrders = siblingOrders.length > 0 ? siblingOrders : [order];
  const siblingIds = targetOrders.map((o) => o.id);
  const [payment] = await dbOrTx
    .select()
    .from(orderPayments)
    .where(inArray(orderPayments.orderId, siblingIds))
    .limit(1);

  return {
    targetOrders,
    bundle: bundle ?? null,
    orderPayment: payment ?? null,
  };
}

const cancelOrderSchema = z.object({
  reason: z.string().trim().max(500).optional(),
});

const transitionOrderSchema = z.object({
  status: z.enum([
    ORDER_STATUSES.MERCHANT_ACCEPTED,
    ORDER_STATUSES.PREPARING,
    ORDER_STATUSES.READY_FOR_PICKUP,
    ORDER_STATUSES.CANCELLED,
  ]),
  reason: z.string().max(300).optional(),
});

const parcelEstimateSchema = z.object({
  pickupLatitude: z.number().min(-90).max(90),
  pickupLongitude: z.number().min(-180).max(180),
  dropoffLatitude: z.number().min(-90).max(90),
  dropoffLongitude: z.number().min(-180).max(180),
  packageSize: z
    .enum([PARCEL_SIZES.DOCUMENT, PARCEL_SIZES.SMALL, PARCEL_SIZES.MEDIUM, PARCEL_SIZES.LARGE])
    .default(PARCEL_SIZES.SMALL),
});

const MAX_PARCEL_DISTANCE_KM = 50;

const quoteOrderSchema = z.object({
  storeId: z.string().uuid(),
  addressId: z.string().uuid(),
  offerCode: z.string().trim().max(64).optional(),
  items: z
    .array(
      z.object({
        catalogItemId: z.string().uuid(),
        variantId: z.string().uuid().optional(),
        quantity: z.number().int().min(1).max(50),
      }),
    )
    .min(1)
    .optional(),
});

const createParcelSchema = parcelEstimateSchema.extend({
  pickupAddress: z.string().min(3).max(300),
  dropoffAddress: z.string().min(3).max(300),
  recipientName: z.string().min(2).max(120),
  recipientPhone: z.string().min(7).max(20),
  packageDescription: z.string().max(300).optional(),
  paymentMethod: z.enum(['online', 'cod', 'wallet']).default('online'),
  idempotencyKey: z.string().trim().min(8).max(128).optional(),
});

const PARCEL_SIZE_MULTIPLIER: Record<string, number> = {
  [PARCEL_SIZES.DOCUMENT]: 1.0,
  [PARCEL_SIZES.SMALL]: 1.15,
  [PARCEL_SIZES.MEDIUM]: 1.4,
  [PARCEL_SIZES.LARGE]: 1.8,
};

function computeParcelFee(
  distanceKm: number,
  packageSize: string,
): {
  distanceKm: number;
  estimatedMinutes: number;
  fee: number;
  driverPayout: number;
} {
  const safeDist = Math.max(0.5, Number(distanceKm.toFixed(2)));
  const multiplier = PARCEL_SIZE_MULTIPLIER[packageSize] ?? 1.15;
  const rawFee = (30 + safeDist * 12) * multiplier;
  const fee = roundMoney(rawFee);
  const driverPayout = roundMoney(Math.max(25, fee * 0.8));
  const estimatedMinutes = Math.max(12, Math.round(safeDist * 4 + 8));
  return { distanceKm: safeDist, estimatedMinutes, fee, driverPayout };
}

@ApiTags('Orders')
@ApiBearerAuth()
@ApiCookieAuth('allgo.session_token')
@Controller()
@UseGuards(AuthGuard)
export class OrdersController {
  constructor(private readonly realtime: RealtimeService) {}

  @Get('cart/mine')
  async listMyCarts(@CurrentIdentity() identity: AuthenticatedIdentity) {
    if (!identity.customerProfile) {
      return [];
    }
    const db = getDb();
    const carts = await db
      .select({
        cartId: shoppingCarts.id,
        storeId: shoppingCarts.storeId,
        storeName: stores.name,
      })
      .from(shoppingCarts)
      .innerJoin(stores, eq(shoppingCarts.storeId, stores.id))
      .where(eq(shoppingCarts.customerId, identity.customerProfile.id));

    const results = [];
    for (const c of carts) {
      // oxlint-disable-next-line eslint/no-await-in-loop
      const items = await db
        .select({
          id: cartItems.id,
          catalogItemId: cartItems.catalogItemId,
          variantId: cartItems.variantId,
          quantity: cartItems.quantity,
          unitPrice: cartItems.unitPrice,
          notes: cartItems.notes,
          itemName: catalogItems.name,
          itemType: catalogItems.itemType,
        })
        .from(cartItems)
        .innerJoin(catalogItems, eq(cartItems.catalogItemId, catalogItems.id))
        .where(eq(cartItems.cartId, c.cartId));
      if (items.length === 0) continue;
      const subtotal = roundMoney(
        items.reduce((sum, i) => sum + Number.parseFloat(i.unitPrice) * i.quantity, 0),
      );
      results.push({
        cartId: c.cartId,
        storeId: c.storeId,
        storeName: c.storeName,
        itemCount: items.reduce((sum, i) => sum + i.quantity, 0),
        subtotal,
        items,
      });
    }
    return results;
  }

  @Delete('cart/:storeId')
  async clearStoreCart(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param('storeId', ParseUUIDPipe) storeId: string,
  ) {
    if (!identity.customerProfile) {
      return { cleared: true };
    }
    const db = getDb();
    const [cart] = await db
      .select({ id: shoppingCarts.id })
      .from(shoppingCarts)
      .where(
        and(
          eq(shoppingCarts.customerId, identity.customerProfile.id),
          eq(shoppingCarts.storeId, storeId),
        ),
      )
      .limit(1);
    if (cart) {
      await db.delete(cartItems).where(eq(cartItems.cartId, cart.id));
    }
    return { cleared: true };
  }

  @Post('orders/quote')
  async quoteOrder(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Body(new ZodValidationPipe(quoteOrderSchema))
    body: z.infer<typeof quoteOrderSchema>,
  ) {
    if (!identity.customerProfile) {
      throw new BadRequestException('Complete customer onboarding first');
    }
    const customerId = identity.customerProfile.id;
    const db = getDb();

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
        and(
          eq(customerAddresses.id, body.addressId),
          eq(customerAddresses.customerId, customerId),
          isNull(customerAddresses.deletedAt),
        ),
      )
      .limit(1);
    if (!address) {
      throw new NotFoundException('Delivery address not found');
    }

    const distanceKm = validateStoreForOrder(store, storeLoc, address);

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
        version: cartItems.version,
        itemName: catalogItems.name,
        basePrice: catalogItems.basePrice,
        itemStoreId: catalogItems.storeId,
        itemIsAvailable: catalogItems.isAvailable,
        variantCatalogItemId: productVariants.catalogItemId,
        variantPrice: productVariants.price,
        variantIsAvailable: productVariants.isAvailable,
      })
      .from(cartItems)
      .innerJoin(catalogItems, eq(cartItems.catalogItemId, catalogItems.id))
      .leftJoin(productVariants, eq(cartItems.variantId, productVariants.id))
      .where(eq(cartItems.cartId, cart.id));
    if (itemsInCart.length === 0) {
      throw new BadRequestException('Shopping cart is empty');
    }

    if (body.items && body.items.length > 0) {
      if (body.items.length !== itemsInCart.length) {
        throw new BadRequestException('Submitted items do not match your active cart');
      }
      const cartKeyCounts = new Map<string, number>();
      for (const ci of itemsInCart) {
        const key = `${ci.catalogItemId}:${ci.variantId ?? ''}:${ci.quantity}`;
        cartKeyCounts.set(key, (cartKeyCounts.get(key) ?? 0) + 1);
      }
      for (const reqItem of body.items) {
        const key = `${reqItem.catalogItemId}:${reqItem.variantId ?? ''}:${reqItem.quantity}`;
        const count = cartKeyCounts.get(key) ?? 0;
        if (count <= 0) {
          throw new BadRequestException('Submitted items do not match your active cart');
        }
        cartKeyCounts.set(key, count - 1);
      }
    }

    const subtotal = buildValidatedOrderLineItems(store.id, itemsInCart).subtotal;

    let discountAmount = 0;
    let appliedOfferCode: string | null = null;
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
      await assertOfferRedemptionLimits(db, offer, customerId);
      const discountVal = Number.parseFloat(offer.discountValue);
      discountAmount =
        offer.discountType === 'percentage'
          ? roundMoney(subtotal * (discountVal / 100))
          : roundMoney(Math.min(subtotal, discountVal));
      appliedOfferCode = offer.code;
    }

    const pricing = calculateSingleOrderPricing(subtotal, distanceKm, discountAmount);

    return {
      storeId: store.id,
      distanceKm: Math.round(distanceKm * 100) / 100,
      subtotal: pricing.subtotal,
      deliveryFee: pricing.deliveryFee,
      discountAmount: pricing.discountAmount,
      taxAmount: pricing.taxAmount,
      totalAmount: pricing.totalAmount,
      appliedOfferCode,
      currency: DEFAULT_CURRENCY,
    };
  }

  @Get('cart/:storeId')
  async getCart(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param('storeId', ParseUUIDPipe) storeId: string,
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
        variantId: cartItems.variantId,
        quantity: cartItems.quantity,
        unitPrice: cartItems.unitPrice,
        notes: cartItems.notes,
        itemName: catalogItems.name,
        itemType: catalogItems.itemType,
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

    let resolvedUnitPrice = item.basePrice;
    if (body.variantId) {
      const [variant] = await db
        .select()
        .from(productVariants)
        .where(
          and(
            eq(productVariants.id, body.variantId),
            eq(productVariants.catalogItemId, item.id),
            eq(productVariants.isAvailable, true),
          ),
        )
        .limit(1);
      if (!variant) {
        throw new BadRequestException('Selected product variant is unavailable for this item');
      }
      resolvedUnitPrice = variant.price;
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
        const [insertedCart] = await tx
          .insert(shoppingCarts)
          .values({
            customerId,
            storeId: body.storeId,
          })
          .onConflictDoNothing()
          .returning();
        cart =
          insertedCart ??
          (
            await tx
              .select()
              .from(shoppingCarts)
              .where(
                and(
                  eq(shoppingCarts.customerId, customerId),
                  eq(shoppingCarts.storeId, body.storeId),
                ),
              )
              .limit(1)
          )[0];
      }

      const variantFilter = body.variantId
        ? eq(cartItems.variantId, body.variantId)
        : isNull(cartItems.variantId);
      const [existingLine] = await tx
        .select()
        .from(cartItems)
        .where(
          and(eq(cartItems.cartId, cart.id), eq(cartItems.catalogItemId, item.id), variantFilter),
        )
        .limit(1);

      const [added] = existingLine
        ? await tx
            .update(cartItems)
            .set({
              quantity: body.quantity,
              unitPrice: resolvedUnitPrice,
              notes: body.notes ?? existingLine.notes,
              version: sql`${cartItems.version} + 1`,
            })
            .where(eq(cartItems.id, existingLine.id))
            .returning()
        : await tx
            .insert(cartItems)
            .values({
              cartId: cart.id,
              catalogItemId: item.id,
              variantId: body.variantId ?? null,
              quantity: body.quantity,
              unitPrice: resolvedUnitPrice,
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

    const scopedKey = scopeIdempotencyKey(customerId, body.idempotencyKey);

    // Idempotency check (scoped per customer)
    const [existingOrder] = await db
      .select()
      .from(orders)
      .where(and(eq(orders.customerId, customerId), eq(orders.idempotencyKey, scopedKey)))
      .limit(1);

    if (existingOrder) {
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
        and(
          eq(customerAddresses.id, body.addressId),
          eq(customerAddresses.customerId, customerId),
          isNull(customerAddresses.deletedAt),
        ),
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
        version: cartItems.version,
        itemName: catalogItems.name,
        basePrice: catalogItems.basePrice,
        itemStoreId: catalogItems.storeId,
        itemIsAvailable: catalogItems.isAvailable,
        variantCatalogItemId: productVariants.catalogItemId,
        variantPrice: productVariants.price,
        variantIsAvailable: productVariants.isAvailable,
      })
      .from(cartItems)
      .innerJoin(catalogItems, eq(cartItems.catalogItemId, catalogItems.id))
      .leftJoin(productVariants, eq(cartItems.variantId, productVariants.id))
      .where(eq(cartItems.cartId, cart.id));

    if (itemsInCart.length === 0) {
      throw new BadRequestException('Shopping cart is empty');
    }

    const distanceKm = validateStoreForOrder(store, storeLoc, address);
    const { lineItems, subtotal } = buildValidatedOrderLineItems(store.id, itemsInCart);

    let discountAmount = 0;
    let appliedOffer: typeof offers.$inferSelect | null = null;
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

      await assertOfferRedemptionLimits(db, offer, customerId);
      appliedOffer = offer;

      const discountVal = Number.parseFloat(offer.discountValue);
      discountAmount =
        offer.discountType === 'percentage'
          ? roundMoney(subtotal * (discountVal / 100))
          : roundMoney(Math.min(subtotal, discountVal));
    }

    const { deliveryFee, discountedSubtotal, taxAmount, totalAmount } = calculateSingleOrderPricing(
      subtotal,
      distanceKm,
      discountAmount,
    );

    if (
      body.expectedTotalAmount !== undefined &&
      toMoneyString(body.expectedTotalAmount) !== toMoneyString(totalAmount)
    ) {
      throw new ConflictException({
        code: 'PRICE_CHANGED',
        message:
          'Order total has changed since your quote. Please review and confirm the updated total.',
        quote: {
          storeId: store.id,
          distanceKm: Math.round(distanceKm * 100) / 100,
          subtotal,
          deliveryFee,
          discountAmount,
          taxAmount,
          totalAmount,
          appliedOfferCode: appliedOffer?.code ?? null,
          currency: DEFAULT_CURRENCY,
        },
      });
    }
    const commission = calculateCommissionBreakdown(discountedSubtotal, 15);

    const isCod = body.paymentMethod === 'cod';
    const initialOrderStatus = isCod ? ORDER_STATUSES.CONFIRMED : ORDER_STATUSES.PAYMENT_PENDING;

    let committedOrder: typeof orders.$inferSelect;
    let committedPaymentId: string;
    try {
      const txResult = await db.transaction(async (tx) => {
        const reservedStock = await reserveStockSequentially(tx, lineItems);

        if (appliedOffer) {
          await lockOfferInTx(tx, appliedOffer.id);
          await assertOfferRedemptionLimits(tx, appliedOffer, customerId);
        }

        const [orderRow] = await tx
          .insert(orders)
          .values({
            orderNumber: generateOrderNumber('ORD'),
            idempotencyKey: scopedKey,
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
            status: initialOrderStatus,
            paymentStatus: 'pending',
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

        const createdOrder = orderRow;
        await tx.insert(orderItems).values(
          lineItems.map((li) => ({
            orderId: createdOrder.id,
            catalogItemId: li.catalogItemId,
            variantId: li.variantId,
            sourceCartItemId: li.id,
            sourceCartItemVersion: li.version,
            itemNameSnapshot: li.itemName,
            quantity: li.quantity,
            unitPrice: toMoneyString(li.unitPrice),
            lineTotal: toMoneyString(li.lineTotal),
          })),
        );

        await finalizeReservedStockInTx(tx, reservedStock, createdOrder.id, false);

        if (appliedOffer) {
          await tx.insert(offerRedemptions).values({
            offerId: appliedOffer.id,
            customerId,
            orderId: createdOrder.id,
            discountAmount: toMoneyString(discountAmount),
          });
        }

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
            provider: isCod ? 'cod' : env.PAYMENT_PROVIDER,
            paymentMethod: body.paymentMethod,
            amount: toMoneyString(totalAmount),
            status: 'pending',
            idempotencyKey: scopedKey,
          })
          .returning();

        if (isCod) {
          await tx.insert(paymentTransactions).values({
            orderPaymentId: orderPayment.id,
            provider: 'cod',
            providerTransactionId: `cod_${body.storeId.slice(0, 8)}_${scopedKey.slice(0, 12)}`,
            transactionType: 'charge',
            amount: toMoneyString(totalAmount),
            status: 'pending',
          });
          // Clear submitted cart lines atomically only for confirmed COD orders
          await clearSubmittedOrderCartLinesInTx(tx, customerId, [createdOrder]);
        }

        await tx.insert(inAppNotifications).values({
          userId: identity.userId,
          appId: 'customer',
          title: `Order ${createdOrder.orderNumber} placed`,
          body: isCod
            ? `Your order at ${store.name} has been confirmed.`
            : `Your order at ${store.name} is awaiting payment.`,
          eventType: 'order.created',
        });

        return { createdOrder, orderPaymentId: orderPayment.id };
      });
      committedOrder = txResult.createdOrder;
      committedPaymentId = txResult.orderPaymentId;
    } catch (err) {
      if (isUniqueViolation(err)) {
        const [replayedOrder] = await db
          .select()
          .from(orders)
          .where(and(eq(orders.customerId, customerId), eq(orders.idempotencyKey, scopedKey)))
          .limit(1);
        if (replayedOrder) {
          return replayedOrder;
        }
      }
      throw err;
    }

    if (!isCod) {
      try {
        const paymentResult = await createMockOrProviderPaymentIntent(env.PAYMENT_PROVIDER, {
          amount: totalAmount,
          referenceId: body.storeId.slice(0, 8),
          idempotencyKey: scopedKey,
          customerUserId: identity.userId,
        });
        if (paymentResult.status === 'failed') {
          throw new DefinitePaymentFailureException('Payment failed');
        }

        committedOrder = await db.transaction(async (tx) => {
          const nextStatus =
            paymentResult.status === 'captured'
              ? ORDER_STATUSES.CONFIRMED
              : ORDER_STATUSES.PAYMENT_PENDING;

          let finalOrder = committedOrder;
          if (paymentResult.status === 'captured') {
            const [updated] = await tx
              .update(orders)
              .set({ paymentStatus: 'captured', status: nextStatus })
              .where(
                and(
                  eq(orders.id, committedOrder.id),
                  eq(orders.status, ORDER_STATUSES.PAYMENT_PENDING),
                ),
              )
              .returning();
            if (updated) {
              finalOrder = updated;
              // oxlint-disable-next-line eslint/no-await-in-loop
          await tx.insert(orderStatusHistory).values({
                orderId: committedOrder.id,
                fromStatus: ORDER_STATUSES.PAYMENT_PENDING,
                toStatus: ORDER_STATUSES.CONFIRMED,
                changedByUserId: identity.userId,
                reason: `Payment captured (${paymentResult.providerTransactionId})`,
              });
              await deductCapturedInventoryInTx(tx, [committedOrder.id]);
              await clearSubmittedOrderCartLinesInTx(tx, customerId, [committedOrder]);
            }
          }

          await tx
            .update(orderPayments)
            .set({ status: paymentResult.status })
            .where(eq(orderPayments.id, committedPaymentId));

          await tx
            .insert(paymentTransactions)
            .values({
              orderPaymentId: committedPaymentId,
              provider: paymentResult.provider,
              providerTransactionId: paymentResult.providerTransactionId,
              transactionType: 'charge',
              amount: toMoneyString(totalAmount),
              status: paymentResult.status,
            })
            .onConflictDoNothing();

          return finalOrder;
        });
      } catch (err) {
        if (isDefiniteProviderFailure(err)) {
          const failedOrderKey = `${scopedKey}:failed:${committedOrder.id.slice(0, 8)}`;
          await db
            .transaction(async (tx) => {
              await tx
                .update(orders)
                .set({
                  status: ORDER_STATUSES.CANCELLED,
                  paymentStatus: 'failed',
                  idempotencyKey: failedOrderKey,
                })
                .where(
                  and(
                    eq(orders.id, committedOrder.id),
                    eq(orders.status, ORDER_STATUSES.PAYMENT_PENDING),
                  ),
                );
              await tx
                .update(orderPayments)
                .set({ status: 'failed', idempotencyKey: failedOrderKey })
                .where(eq(orderPayments.id, committedPaymentId));
              await restockOrReleaseOrderInventoryInTx(tx, committedOrder.id, false);
              await tx
                .delete(offerRedemptions)
                .where(eq(offerRedemptions.orderId, committedOrder.id));
            })
            .catch(() => undefined);
        } else {
          // Ambiguous outcome (timeout / network error): keep order & stock reserved, mark reconcilable
          await db
            .transaction(async (tx) => {
              await tx
                .insert(paymentTransactions)
                .values({
                  orderPaymentId: committedPaymentId,
                  provider: env.PAYMENT_PROVIDER,
                  providerTransactionId: scopedKey,
                  transactionType: 'charge',
                  amount: toMoneyString(totalAmount),
                  status: 'pending',
                  rawPayload: {
                    reconciliationRequired: true,
                    reason: err instanceof Error ? err.message : 'Ambiguous provider error',
                  },
                })
                .onConflictDoNothing();
            })
            .catch(() => undefined);
        }
        throw err;
      }
    }

    try {
      await this.realtime.notifyOrderParties({
        orderId: committedOrder.id,
        eventType: 'order.created',
        merchantTitle: `New Order ${committedOrder.orderNumber}`,
        merchantBody: `New order received at ${store.name}. Tap to accept & prepare.`,
        payload: { status: committedOrder.status, orderNumber: committedOrder.orderNumber },
      });
    } catch {
      // Post-commit notification failure must not fail a committed order.
    }

    return committedOrder;
  }

  private async prepareBundledOrderContext(
    db: ReturnType<typeof getDb>,
    customerId: string,
    body: {
      stores: Array<{ storeId: string; orderType: 'food' | 'grocery' | 'product' | 'home_food' }>;
      addressId: string;
      offerCode?: string;
    },
  ) {
    if (body.offerCode) {
      throw new BadRequestException('Offer codes are not supported for bundled orders');
    }

    const uniqueStoreIds = new Set(body.stores.map((s) => s.storeId));
    if (uniqueStoreIds.size !== body.stores.length) {
      throw new BadRequestException('Duplicate store IDs are not allowed in a bundle');
    }

    const [address] = await db
      .select()
      .from(customerAddresses)
      .where(
        and(
          eq(customerAddresses.id, body.addressId),
          eq(customerAddresses.customerId, customerId),
          isNull(customerAddresses.deletedAt),
        ),
      )
      .limit(1);

    if (!address) {
      throw new NotFoundException('Delivery address not found');
    }

    const storeEntries = await Promise.all(
      body.stores.map(async (entry) => {
        const [store] = await db.select().from(stores).where(eq(stores.id, entry.storeId)).limit(1);
        if (!store) {
          throw new NotFoundException(`Store ${entry.storeId} not found`);
        }
        const [storeLoc] = await db
          .select()
          .from(storeLocations)
          .where(eq(storeLocations.storeId, store.id))
          .limit(1);
        const [cart] = await db
          .select()
          .from(shoppingCarts)
          .where(and(eq(shoppingCarts.customerId, customerId), eq(shoppingCarts.storeId, store.id)))
          .limit(1);
        if (!cart) {
          throw new BadRequestException(`Shopping cart is empty for store ${store.name}`);
        }
        const itemsInCart = await db
          .select({
            id: cartItems.id,
            catalogItemId: cartItems.catalogItemId,
            variantId: cartItems.variantId,
            quantity: cartItems.quantity,
            version: cartItems.version,
            itemName: catalogItems.name,
            basePrice: catalogItems.basePrice,
            itemStoreId: catalogItems.storeId,
            itemIsAvailable: catalogItems.isAvailable,
            variantCatalogItemId: productVariants.catalogItemId,
            variantPrice: productVariants.price,
            variantIsAvailable: productVariants.isAvailable,
          })
          .from(cartItems)
          .innerJoin(catalogItems, eq(cartItems.catalogItemId, catalogItems.id))
          .leftJoin(productVariants, eq(cartItems.variantId, productVariants.id))
          .where(eq(cartItems.cartId, cart.id));
        if (itemsInCart.length === 0) {
          throw new BadRequestException(`Shopping cart is empty for store ${store.name}`);
        }

        validateStoreForOrder(store, storeLoc, address);
        const { lineItems, subtotal: storeSubtotal } = buildValidatedOrderLineItems(
          store.id,
          itemsInCart,
        );

        return {
          store,
          orderType: entry.orderType,
          latitude: storeLoc?.latitude ?? address.latitude,
          longitude: storeLoc?.longitude ?? address.longitude,
          addressLabel: storeLoc ? `${store.name} (${storeLoc.addressLine1})` : store.name,
          cartId: cart.id,
          subtotal: storeSubtotal,
          lineItems,
        };
      }),
    );

    // Ensure bundled stores are reasonably close to one another for a single rider route
    for (let i = 1; i < storeEntries.length; i++) {
      const dist = haversineDistanceKm(
        { latitude: storeEntries[0].latitude, longitude: storeEntries[0].longitude },
        { latitude: storeEntries[i].latitude, longitude: storeEntries[i].longitude },
      );
      if (dist > MAX_BUNDLE_DISTANCE_KM) {
        throw new BadRequestException(
          `Stores in a single delivery bundle must be within ${MAX_BUNDLE_DISTANCE_KM} km of each other`,
        );
      }
    }

    const pricing = calculateBundleOrderPricing(
      storeEntries.map((se) => ({
        storeId: se.store.id,
        storeName: se.store.name,
        orderType: se.orderType,
        subtotal: se.subtotal,
        location: { latitude: se.latitude, longitude: se.longitude },
      })),
      { latitude: address.latitude, longitude: address.longitude },
    );

    return { address, storeEntries, pricing };
  }

  @Post('orders/bundle/quote')
  async quoteBundledOrder(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Body(new ZodValidationPipe(quoteBundleOrderSchema))
    body: z.infer<typeof quoteBundleOrderSchema>,
  ) {
    if (!identity.customerProfile) {
      throw new BadRequestException('Complete customer onboarding first');
    }
    const db = getDb();
    const { storeEntries, pricing } = await this.prepareBundledOrderContext(
      db,
      identity.customerProfile.id,
      body,
    );

    return {
      currency: DEFAULT_CURRENCY,
      routeDistanceKm: Math.round(pricing.routeDistanceKm * 100) / 100,
      subtotal: pricing.subtotal,
      discountAmount: pricing.discountAmount,
      taxAmount: pricing.taxAmount,
      deliveryFee: pricing.deliveryFee,
      extraStopCount: pricing.extraStopCount,
      extraStopSurcharge: pricing.extraStopSurcharge,
      totalAmount: pricing.totalAmount,
      appliedOfferCode: null,
      offerSupported: false,
      quotedAt: new Date().toISOString(),
      orderedStops: pricing.orderedStops.map((stop, idx) => ({
        storeId: stop.storeId,
        storeName: stop.storeName,
        orderType: stop.orderType,
        stopSequence: idx + 1,
      })),
      stores: pricing.stores.map((s) => {
        const entry = storeEntries.find((se) => se.store.id === s.storeId);
        return {
          storeId: s.storeId,
          storeName: s.storeName,
          orderType: s.orderType,
          subtotal: s.subtotal,
          deliveryFee: s.deliveryFee,
          taxAmount: s.taxAmount,
          discountAmount: s.discountAmount,
          totalAmount: s.totalAmount,
          itemCount: entry ? entry.lineItems.reduce((sum, li) => sum + li.quantity, 0) : 0,
        };
      }),
    };
  }

  @Post('orders/bundle')
  async createBundledOrder(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Body(new ZodValidationPipe(createBundleOrderSchema))
    body: z.infer<typeof createBundleOrderSchema>,
  ) {
    if (!identity.customerProfile) {
      throw new BadRequestException('Complete customer onboarding first');
    }
    if (body.offerCode) {
      throw new BadRequestException('Offer codes are not supported for bundled orders');
    }
    const customerId = identity.customerProfile.id;
    const db = getDb();
    const env = getServerEnv();

    const scopedKey = scopeIdempotencyKey(customerId, body.idempotencyKey);

    const [existingBundle] = await db
      .select()
      .from(orderBundles)
      .where(
        and(eq(orderBundles.customerId, customerId), eq(orderBundles.idempotencyKey, scopedKey)),
      )
      .limit(1);

    if (existingBundle) {
      return loadBundleReplayResult(db, existingBundle);
    }

    const { address, storeEntries, pricing } = await this.prepareBundledOrderContext(
      db,
      customerId,
      body,
    );
    const {
      orderedStops,
      routeDistanceKm,
      deliveryFee,
      subtotal: bundleSubtotal,
      taxAmount: bundleTax,
      totalAmount: bundleTotal,
    } = pricing;

    if (
      body.expectedTotalAmount !== undefined &&
      toMoneyString(body.expectedTotalAmount) !== toMoneyString(bundleTotal)
    ) {
      throw new ConflictException({
        code: 'PRICE_CHANGED',
        message:
          'Bundle total has changed since your quote. Please review and confirm the updated total.',
        quote: {
          currency: DEFAULT_CURRENCY,
          routeDistanceKm: Math.round(routeDistanceKm * 100) / 100,
          subtotal: bundleSubtotal,
          discountAmount: pricing.discountAmount,
          taxAmount: bundleTax,
          deliveryFee,
          extraStopCount: pricing.extraStopCount,
          extraStopSurcharge: pricing.extraStopSurcharge,
          totalAmount: bundleTotal,
          appliedOfferCode: null,
          offerSupported: false,
          quotedAt: new Date().toISOString(),
          orderedStops: orderedStops.map((stop, idx) => ({
            storeId: stop.storeId,
            storeName: stop.storeName,
            orderType: stop.orderType,
            stopSequence: idx + 1,
          })),
          stores: pricing.stores.map((s) => {
            const entry = storeEntries.find((se) => se.store.id === s.storeId);
            return {
              storeId: s.storeId,
              storeName: s.storeName,
              orderType: s.orderType,
              subtotal: s.subtotal,
              deliveryFee: s.deliveryFee,
              taxAmount: s.taxAmount,
              discountAmount: s.discountAmount,
              totalAmount: s.totalAmount,
              itemCount: entry ? entry.lineItems.reduce((sum, li) => sum + li.quantity, 0) : 0,
            };
          }),
        },
      });
    }

    const isCod = body.paymentMethod === 'cod';
    const initialStatus = isCod ? ORDER_STATUSES.CONFIRMED : ORDER_STATUSES.PAYMENT_PENDING;

    let result: {
      bundle: typeof orderBundles.$inferSelect;
      orders: Array<typeof orders.$inferSelect>;
      deliveryJob: typeof deliveryJobs.$inferSelect;
    };
    let committedPaymentId: string;
    try {
      const txResult = await db.transaction(async (tx) => {
        const reservedByStore = new Map<string, ReservedStockItem[]>();
        for (const se of storeEntries) {
          // oxlint-disable-next-line eslint/no-await-in-loop
          const storeReserved = await reserveStockSequentially(tx, se.lineItems);
          reservedByStore.set(se.store.id, storeReserved);
        }

        const [bundle] = await tx
          .insert(orderBundles)
          .values({
            bundleNumber: generateOrderNumber('BND'),
            idempotencyKey: scopedKey,
            customerId,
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
            subtotal: toMoneyString(bundleSubtotal),
            deliveryFee: toMoneyString(deliveryFee),
            taxAmount: toMoneyString(bundleTax),
            discountAmount: '0.00',
            totalAmount: toMoneyString(bundleTotal),
            paymentMethod: body.paymentMethod,
            paymentStatus: 'pending',
            status: initialStatus,
          })
          .returning();

        const createdOrdersByStore = new Map<string, typeof orders.$inferSelect>();

        for (const se of storeEntries) {
          const storePricing = pricing.stores.find((s) => s.storeId === se.store.id)!;
          const storeTax = storePricing.taxAmount;
          const storeCommission = calculateCommissionBreakdown(se.subtotal, 15);
          const allocatedDelivery = storePricing.deliveryFee;
          const storeTotal = storePricing.totalAmount;

          // oxlint-disable-next-line eslint/no-await-in-loop
          const [createdOrder] = await tx
            .insert(orders)
            .values({
              orderNumber: generateOrderNumber('ORD'),
              idempotencyKey: `${scopedKey}:${se.store.id}`,
              customerId,
              bundleId: bundle.id,
              merchantAccountId: se.store.merchantAccountId,
              storeId: se.store.id,
              storeNameSnapshot: se.store.name,
              deliveryAddressId: address.id,
              deliveryAddressSnapshot: bundle.deliveryAddressSnapshot,
              deliveryLatitude: address.latitude,
              deliveryLongitude: address.longitude,
              orderType: se.orderType,
              status: initialStatus,
              paymentStatus: 'pending',
              paymentMethod: body.paymentMethod,
              subtotal: toMoneyString(se.subtotal),
              deliveryFee: toMoneyString(allocatedDelivery),
              taxAmount: toMoneyString(storeTax),
              discountAmount: '0.00',
              platformCommission: toMoneyString(storeCommission.platformCommission),
              totalAmount: toMoneyString(storeTotal),
              notes: body.notes ?? null,
            })
            .returning();

          createdOrdersByStore.set(se.store.id, createdOrder);

          // oxlint-disable-next-line eslint/no-await-in-loop
          await tx.insert(orderItems).values(
            se.lineItems.map((li) => ({
              orderId: createdOrder.id,
              catalogItemId: li.catalogItemId,
              variantId: li.variantId,
              sourceCartItemId: li.id,
              sourceCartItemVersion: li.version,
              itemNameSnapshot: li.itemName,
              quantity: li.quantity,
              unitPrice: toMoneyString(li.unitPrice),
              lineTotal: toMoneyString(li.lineTotal),
            })),
          );

          // oxlint-disable-next-line eslint/no-await-in-loop
          await finalizeReservedStockInTx(
            tx,
            reservedByStore.get(se.store.id) ?? [],
            createdOrder.id,
            false,
          );

          // oxlint-disable-next-line eslint/no-await-in-loop
          await tx.insert(orderStatusHistory).values({
            orderId: createdOrder.id,
            fromStatus: null,
            toStatus: createdOrder.status,
            changedByUserId: identity.userId,
          });
        }

        if (isCod) {
          await clearSubmittedOrderCartLinesInTx(
            tx,
            customerId,
            Array.from(createdOrdersByStore.values()),
          );
        }

        const firstStop = orderedStops[0];
        const [deliveryJob] = await tx
          .insert(deliveryJobs)
          .values({
            bundleId: bundle.id,
            status: DELIVERY_JOB_STATUSES.PENDING_ASSIGNMENT,
            pickupLatitude: firstStop.location.latitude,
            pickupLongitude: firstStop.location.longitude,
            dropoffLatitude: address.latitude,
            dropoffLongitude: address.longitude,
            estimatedDistanceKm: routeDistanceKm,
            payoutAmount: toMoneyString(
              Math.max(25, routeDistanceKm * 7 + (orderedStops.length - 1) * 12),
            ),
          })
          .returning();

        const stopRows: Array<typeof deliveryStops.$inferInsert> = orderedStops.map(
          (stop, index) => {
            const entry = storeEntries.find((se) => se.store.id === stop.storeId)!;
            const childOrder = createdOrdersByStore.get(stop.storeId)!;
            return {
              deliveryJobId: deliveryJob.id,
              orderId: childOrder.id,
              storeId: stop.storeId,
              stopType: DELIVERY_STOP_TYPES.PICKUP,
              sequence: index + 1,
              addressLabel: entry.addressLabel,
              latitude: stop.location.latitude,
              longitude: stop.location.longitude,
              status: DELIVERY_STOP_STATUSES.PENDING,
            };
          },
        );

        stopRows.push({
          deliveryJobId: deliveryJob.id,
          orderId: createdOrdersByStore.get(firstStop.storeId)!.id,
          storeId: firstStop.storeId,
          stopType: DELIVERY_STOP_TYPES.DROPOFF,
          sequence: orderedStops.length + 1,
          addressLabel: `${address.label}: ${address.addressLine1}`,
          latitude: address.latitude,
          longitude: address.longitude,
          status: DELIVERY_STOP_STATUSES.PENDING,
        });

        await tx.insert(deliveryStops).values(stopRows);

        const firstOrder = Array.from(createdOrdersByStore.values())[0];
        const [orderPayment] = await tx
          .insert(orderPayments)
          .values({
            orderId: firstOrder.id,
            provider: isCod ? 'cod' : env.PAYMENT_PROVIDER,
            paymentMethod: body.paymentMethod,
            amount: toMoneyString(bundleTotal),
            status: 'pending',
            idempotencyKey: scopedKey,
          })
          .returning();

        if (isCod) {
          await tx.insert(paymentTransactions).values({
            orderPaymentId: orderPayment.id,
            provider: 'cod',
            providerTransactionId: `cod_bnd_${customerId.slice(0, 6)}_${scopedKey.slice(0, 12)}`,
            transactionType: 'charge',
            amount: toMoneyString(bundleTotal),
            status: 'pending',
          });
        }

        await tx.insert(inAppNotifications).values({
          userId: identity.userId,
          appId: 'customer',
          title: `Bundle ${bundle.bundleNumber} placed`,
          body: isCod
            ? `Your single-delivery order across ${storeEntries.length} stores is confirmed.`
            : `Your single-delivery order across ${storeEntries.length} stores is awaiting payment.`,
          eventType: 'order.bundle.created',
        });

        return {
          bundle,
          orders: Array.from(createdOrdersByStore.values()),
          deliveryJob,
          orderPaymentId: orderPayment.id,
        };
      });
      result = {
        bundle: txResult.bundle,
        orders: txResult.orders,
        deliveryJob: txResult.deliveryJob,
      };
      committedPaymentId = txResult.orderPaymentId;
    } catch (err) {
      if (isUniqueViolation(err)) {
        const [replayedBundle] = await db
          .select()
          .from(orderBundles)
          .where(
            and(
              eq(orderBundles.customerId, customerId),
              eq(orderBundles.idempotencyKey, scopedKey),
            ),
          )
          .limit(1);
        if (replayedBundle) {
          return loadBundleReplayResult(db, replayedBundle);
        }
      }
      throw err;
    }

    if (!isCod) {
      try {
        const paymentResult = await createMockOrProviderPaymentIntent(env.PAYMENT_PROVIDER, {
          amount: bundleTotal,
          referenceId: `BND_${customerId.slice(0, 6)}`,
          idempotencyKey: scopedKey,
          customerUserId: identity.userId,
        });
        if (paymentResult.status === 'failed') {
          throw new DefinitePaymentFailureException('Payment failed');
        }

        result = await db.transaction(async (tx) => {
          let updatedBundle = result.bundle;
          let updatedOrders = result.orders;
          const childIds = result.orders.map((o) => o.id);

          if (paymentResult.status === 'captured') {
            const [bRow] = await tx
              .update(orderBundles)
              .set({ paymentStatus: 'captured', status: ORDER_STATUSES.CONFIRMED })
              .where(
                and(
                  eq(orderBundles.id, result.bundle.id),
                  eq(orderBundles.status, ORDER_STATUSES.PAYMENT_PENDING),
                ),
              )
              .returning();
            if (bRow) {
              updatedBundle = bRow;
            }

            const oRows = await tx
              .update(orders)
              .set({ paymentStatus: 'captured', status: ORDER_STATUSES.CONFIRMED })
              .where(
                and(
                  eq(orders.bundleId, result.bundle.id),
                  eq(orders.status, ORDER_STATUSES.PAYMENT_PENDING),
                ),
              )
              .returning();
            if (oRows.length > 0) {
              updatedOrders = oRows;
              for (const child of oRows) {
                // oxlint-disable-next-line eslint/no-await-in-loop
                // oxlint-disable-next-line eslint/no-await-in-loop
          await tx.insert(orderStatusHistory).values({
                  orderId: child.id,
                  fromStatus: ORDER_STATUSES.PAYMENT_PENDING,
                  toStatus: ORDER_STATUSES.CONFIRMED,
                  changedByUserId: identity.userId,
                  reason: `Payment captured (${paymentResult.providerTransactionId})`,
                });
              }
              await deductCapturedInventoryInTx(tx, childIds);
              await clearSubmittedOrderCartLinesInTx(tx, customerId, updatedOrders);
            }
          }

          await tx
            .update(orderPayments)
            .set({ status: paymentResult.status })
            .where(eq(orderPayments.id, committedPaymentId));

          await tx
            .insert(paymentTransactions)
            .values({
              orderPaymentId: committedPaymentId,
              provider: paymentResult.provider,
              providerTransactionId: paymentResult.providerTransactionId,
              transactionType: 'charge',
              amount: toMoneyString(bundleTotal),
              status: paymentResult.status,
            })
            .onConflictDoNothing();

          return {
            bundle: updatedBundle,
            orders: updatedOrders,
            deliveryJob: result.deliveryJob,
          };
        });
      } catch (err) {
        if (isDefiniteProviderFailure(err)) {
          const failedSuffix = `failed:${result.bundle.id.slice(0, 8)}`;
          await db
            .transaction(async (tx) => {
              await tx
                .update(orderBundles)
                .set({
                  status: ORDER_STATUSES.CANCELLED,
                  paymentStatus: 'failed',
                  idempotencyKey: `${scopedKey}:${failedSuffix}`,
                })
                .where(
                  and(
                    eq(orderBundles.id, result.bundle.id),
                    eq(orderBundles.status, ORDER_STATUSES.PAYMENT_PENDING),
                  ),
                );
              for (const child of result.orders) {
                // oxlint-disable-next-line eslint/no-await-in-loop
                await tx
                  .update(orders)
                  .set({
                    status: ORDER_STATUSES.CANCELLED,
                    paymentStatus: 'failed',
                    idempotencyKey: `${scopedKey}:${child.storeId}:${failedSuffix}`,
                  })
                  .where(
                    and(eq(orders.id, child.id), eq(orders.status, ORDER_STATUSES.PAYMENT_PENDING)),
                  );
                // oxlint-disable-next-line eslint/no-await-in-loop
                await restockOrReleaseOrderInventoryInTx(tx, child.id, false);
              }
              await tx
                .update(deliveryJobs)
                .set({ status: DELIVERY_JOB_STATUSES.CANCELLED })
                .where(eq(deliveryJobs.bundleId, result.bundle.id));
              await tx
                .update(orderPayments)
                .set({ status: 'failed', idempotencyKey: `${scopedKey}:${failedSuffix}` })
                .where(eq(orderPayments.id, committedPaymentId));
            })
            .catch(() => undefined);
        } else {
          await db
            .transaction(async (tx) => {
              await tx
                .insert(paymentTransactions)
                .values({
                  orderPaymentId: committedPaymentId,
                  provider: env.PAYMENT_PROVIDER,
                  providerTransactionId: scopedKey,
                  transactionType: 'charge',
                  amount: toMoneyString(bundleTotal),
                  status: 'pending',
                  rawPayload: {
                    reconciliationRequired: true,
                    reason: err instanceof Error ? err.message : 'Ambiguous provider error',
                  },
                })
                .onConflictDoNothing();
            })
            .catch(() => undefined);
        }
        throw err;
      }
    }

    try {
      await this.realtime.notifyBundleParties({
        bundleId: result.bundle.id,
        eventType: 'order.bundle.created',
        merchantTitle: `New Bundle Order ${result.bundle.bundleNumber}`,
        merchantBody: `New bundled order received across ${result.orders.length} stores.`,
        payload: { bundleId: result.bundle.id, deliveryJobId: result.deliveryJob.id },
      });
      if (initialStatus === ORDER_STATUSES.CONFIRMED) {
        await this.realtime.broadcastToOnlinePartners({
          eventType: 'delivery.available',
          title: 'New Bundled Delivery Available',
          body: `Multi-store bundle (${result.orders.length} stops) ready to accept.`,
          payload: { deliveryJobId: result.deliveryJob.id, bundleId: result.bundle.id },
        });
      }
    } catch {
      // Post-commit notification failure must not fail a committed bundle order.
    }

    return result;
  }

  @Get('orders/mine')
  async listCustomerOrders(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Query('limit') limitParam?: string,
    @Query('offset') offsetParam?: string,
  ) {
    if (!identity.customerProfile) {
      return [];
    }
    const parsedLimit = Number.parseInt(limitParam ?? '50', 10);
    const limit = Number.isFinite(parsedLimit) ? Math.min(50, Math.max(1, parsedLimit)) : 50;
    const parsedOffset = Number.parseInt(offsetParam ?? '0', 10);
    const offset = Number.isFinite(parsedOffset) ? Math.max(0, parsedOffset) : 0;

    const db = getDb();
    const rows = await db
      .select()
      .from(orders)
      .where(eq(orders.customerId, identity.customerProfile.id))
      .orderBy(desc(orders.createdAt))
      .limit(limit)
      .offset(offset);

    return Promise.all(
      rows.map(async (order) => {
        const [job] = await db
          .select({ id: deliveryJobs.id, status: deliveryJobs.status })
          .from(deliveryJobs)
          .where(
            order.bundleId
              ? eq(deliveryJobs.bundleId, order.bundleId)
              : eq(deliveryJobs.orderId, order.id),
          )
          .limit(1);
        return Object.assign(order, {
          deliveryJobId: job?.id ?? null,
          deliveryStatus: job?.status ?? null,
        });
      }),
    );
  }

  @Get('orders/:orderId')
  async getOrderTrackingDetail(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param('orderId', ParseUUIDPipe) orderId: string,
  ) {
    const db = getDb();
    const [order] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
    if (!order) {
      throw new NotFoundException('Order not found');
    }

    const isCustomerOwner = identity.customerProfile?.id === order.customerId;
    if (!isCustomerOwner) {
      assertMerchantAccess(identity, order.merchantAccountId, 'orders:read', {
        storeId: order.storeId,
      });
    }

    const [items, timeline, jobRows] = await Promise.all([
      db.select().from(orderItems).where(eq(orderItems.orderId, order.id)),
      db
        .select()
        .from(orderStatusHistory)
        .where(eq(orderStatusHistory.orderId, order.id))
        .orderBy(desc(orderStatusHistory.createdAt)),
      db
        .select()
        .from(deliveryJobs)
        .where(
          order.bundleId
            ? eq(deliveryJobs.bundleId, order.bundleId)
            : eq(deliveryJobs.orderId, order.id),
        )
        .limit(1),
    ]);

    const job = jobRows[0] ?? null;
    let driver: {
      id: string;
      name: string;
      phone: string | null;
      vehicleType: string | null;
      vehicleNumber: string | null;
      latitude: number | null;
      longitude: number | null;
      lastHeartbeatAt: string | null;
    } | null = null;

    if (job?.partnerId) {
      const [partnerRow] = await db
        .select({
          id: mobilityPartnerProfiles.id,
          name: mobilityPartnerProfiles.fullName,
          phone: user.phoneNumber,
          latitude: partnerAvailability.currentLatitude,
          longitude: partnerAvailability.currentLongitude,
          lastHeartbeatAt: partnerAvailability.lastHeartbeatAt,
        })
        .from(mobilityPartnerProfiles)
        .innerJoin(user, eq(mobilityPartnerProfiles.userId, user.id))
        .leftJoin(
          partnerAvailability,
          eq(partnerAvailability.partnerId, mobilityPartnerProfiles.id),
        )
        .where(eq(mobilityPartnerProfiles.id, job.partnerId))
        .limit(1);

      const [vehicleRow] = await db
        .select({
          vehicleType: partnerVehicles.vehicleType,
          registrationNumber: partnerVehicles.registrationNumber,
        })
        .from(partnerVehicles)
        .where(eq(partnerVehicles.partnerId, job.partnerId))
        .limit(1);

      if (partnerRow) {
        driver = {
          id: partnerRow.id,
          name: partnerRow.name,
          phone: partnerRow.phone ?? null,
          vehicleType: vehicleRow?.vehicleType ?? null,
          vehicleNumber: vehicleRow?.registrationNumber ?? null,
          latitude: partnerRow.latitude ?? null,
          longitude: partnerRow.longitude ?? null,
          lastHeartbeatAt: partnerRow.lastHeartbeatAt
            ? partnerRow.lastHeartbeatAt.toISOString()
            : null,
        };
      }
    }

    return {
      ...order,
      items,
      timeline,
      deliveryJobId: job?.id ?? null,
      deliveryStatus: job?.status ?? null,
      pickedUpAt: job?.pickedUpAt ? job.pickedUpAt.toISOString() : null,
      deliveredAt: job?.deliveredAt ? job.deliveredAt.toISOString() : null,
      rideHandoffEligible: job?.rideHandoffEligible ?? false,
      rideHandoffExpiresAt: job?.rideHandoffExpiresAt
        ? job.rideHandoffExpiresAt.toISOString()
        : null,
      driver,
    };
  }

  @Get('orders/store/:storeId')
  async listStoreOrders(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param('storeId', ParseUUIDPipe) storeId: string,
  ) {
    const db = getDb();
    const [store] = await db.select().from(stores).where(eq(stores.id, storeId)).limit(1);

    if (!store) {
      throw new NotFoundException('Store not found');
    }

    assertMerchantAccess(identity, store.merchantAccountId, 'orders:read', {
      storeId: store.id,
      brandId: store.brandId,
    });

    const storeOrders = await db
      .select()
      .from(orders)
      .where(eq(orders.storeId, storeId))
      .orderBy(desc(orders.createdAt))
      .limit(50);

    if (storeOrders.length === 0) {
      return [];
    }

    const orderIds = storeOrders.map((o) => o.id);
    const allItems = await db
      .select()
      .from(orderItems)
      .where(inArray(orderItems.orderId, orderIds));

    const itemsByOrderId = new Map<string, typeof allItems>();
    for (const item of allItems) {
      const arr = itemsByOrderId.get(item.orderId) ?? [];
      arr.push(item);
      itemsByOrderId.set(item.orderId, arr);
    }

    return storeOrders.map((o) =>
      Object.assign(o, {
        items: itemsByOrderId.get(o.id) ?? [],
      }),
    );
  }

  @Post('orders/:orderId/payment/initiate')
  async initiateOrderPayment(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param('orderId', ParseUUIDPipe) orderId: string,
  ) {
    if (!identity.customerProfile) {
      throw new BadRequestException('Complete customer onboarding first');
    }
    const db = getDb();
    const env = getServerEnv();
    const [order] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);

    if (!order) {
      throw new NotFoundException('Order not found');
    }
    assertCustomerOwnership(identity, order.customerId);

    if (
      order.status !== ORDER_STATUSES.PAYMENT_PENDING &&
      order.status !== ORDER_STATUSES.CREATED
    ) {
      throw new BadRequestException(
        `Payment cannot be initiated in order status "${order.status}"`,
      );
    }

    const attemptScopeId = order.bundleId ?? order.id;

    // Step 1: Acquire DB-level advisory lock, recover valid session or reserve a deterministic attempt row
    const prep = await db.transaction(async (tx) => {
      await lockEntityInTx(tx, attemptScopeId);

      const [freshOrder] = await tx.select().from(orders).where(eq(orders.id, orderId)).limit(1);
      if (!freshOrder) {
        throw new NotFoundException('Order not found');
      }
      if (
        freshOrder.status !== ORDER_STATUSES.PAYMENT_PENDING &&
        freshOrder.status !== ORDER_STATUSES.CREATED
      ) {
        throw new BadRequestException(
          `Payment cannot be initiated in order status "${freshOrder.status}"`,
        );
      }

      const resolved = await resolveOrderPaymentTarget(tx, freshOrder);
      const payableAmountStr = resolved.bundle
        ? resolved.bundle.totalAmount
        : freshOrder.totalAmount;

      let paymentId = resolved.orderPayment?.id ?? null;
      let failedAttempts = 0;

      if (paymentId) {
        const existingTxs = await tx
          .select()
          .from(paymentTransactions)
          .where(eq(paymentTransactions.orderPaymentId, paymentId));

        const capturedTx = existingTxs.find(
          (t) => t.transactionType === 'charge' && t.status === 'captured',
        );
        if (capturedTx) {
          return {
            kind: 'existing' as const,
            response: {
              orderId: freshOrder.id,
              provider: capturedTx.provider,
              providerTransactionId: capturedTx.providerTransactionId,
              status: capturedTx.status,
              amount: payableAmountStr,
              currency: freshOrder.currency,
            },
          };
        }

        const recoverablePending = existingTxs.find(
          (t) => t.transactionType === 'charge' && isRecoverablePendingTx(t),
        );
        if (recoverablePending) {
          return {
            kind: 'existing' as const,
            response: {
              orderId: freshOrder.id,
              provider: recoverablePending.provider,
              providerTransactionId: recoverablePending.providerTransactionId,
              status: recoverablePending.status,
              amount: payableAmountStr,
              currency: freshOrder.currency,
            },
          };
        }

        const activeInitiating = existingTxs.find(
          (t) => t.transactionType === 'charge' && t.status === 'initiating',
        );
        if (activeInitiating && !isStaleInitiatingTx(activeInitiating)) {
          throw new BadRequestException('Payment initiation is already in progress');
        }

        const reconcileTarget =
          (activeInitiating && isStaleInitiatingTx(activeInitiating) ? activeInitiating : null) ??
          existingTxs.find((t) => t.transactionType === 'charge' && isReconciliationRequiredTx(t));

        if (reconcileTarget && paymentId) {
          // Replay the exact same providerTransactionId rather than creating an independent charge
          await tx
            .update(paymentTransactions)
            .set({ status: 'initiating' })
            .where(eq(paymentTransactions.id, reconcileTarget.id));

          return {
            kind: 'proceed' as const,
            freshOrder,
            targetOrders: resolved.targetOrders,
            bundle: resolved.bundle,
            paymentId,
            attemptTxId: reconcileTarget.id,
            stableAttemptKey: reconcileTarget.providerTransactionId,
            payableAmountStr,
          };
        }

        // Expire any stale pending/authorized rows that lack a recoverable gateway session
        for (const stale of existingTxs) {
          if (
            stale.transactionType === 'charge' &&
            (stale.status === 'pending' || stale.status === 'authorized')
          ) {
            // oxlint-disable-next-line eslint/no-await-in-loop
            await tx
              .update(paymentTransactions)
              .set({ status: 'failed' })
              .where(eq(paymentTransactions.id, stale.id));
            failedAttempts += 1;
          } else if (stale.transactionType === 'charge' && stale.status === 'failed') {
            failedAttempts += 1;
          }
        }
      }

      const stableAttemptKey = `pay_${attemptScopeId}_${failedAttempts + 1}`;
      if (!paymentId) {
        const [createdPay] = await tx
          .insert(orderPayments)
          .values({
            orderId: freshOrder.id,
            provider: env.PAYMENT_PROVIDER,
            paymentMethod: freshOrder.paymentMethod,
            amount: payableAmountStr,
            status: 'pending',
            idempotencyKey: stableAttemptKey,
          })
          .returning();
        paymentId = createdPay.id;
      }

      const [attemptTx] = await tx
        .insert(paymentTransactions)
        .values({
          orderPaymentId: paymentId,
          provider: env.PAYMENT_PROVIDER,
          providerTransactionId: stableAttemptKey,
          transactionType: 'charge',
          amount: payableAmountStr,
          status: 'initiating',
        })
        .returning();

      return {
        kind: 'proceed' as const,
        freshOrder,
        targetOrders: resolved.targetOrders,
        bundle: resolved.bundle,
        paymentId,
        attemptTxId: attemptTx.id,
        stableAttemptKey,
        payableAmountStr,
      };
    });

    if (prep.kind === 'existing') {
      return prep.response;
    }

    const total = Number.parseFloat(prep.payableAmountStr);
    let paymentResult: Awaited<ReturnType<typeof createMockOrProviderPaymentIntent>>;
    try {
      paymentResult = await createMockOrProviderPaymentIntent(env.PAYMENT_PROVIDER, {
        amount: total,
        referenceId: attemptScopeId.slice(0, 8),
        idempotencyKey: prep.stableAttemptKey,
        customerUserId: identity.userId,
      });
      if (paymentResult.status === 'failed') {
        throw new DefinitePaymentFailureException('Payment initiation failed');
      }
    } catch (err) {
      await db
        .transaction(async (tx) => {
          if (isDefiniteProviderFailure(err)) {
            await tx
              .update(paymentTransactions)
              .set({ status: 'failed' })
              .where(eq(paymentTransactions.id, prep.attemptTxId));
          } else {
            await tx
              .update(paymentTransactions)
              .set({
                status: 'pending',
                rawPayload: {
                  reconciliationRequired: true,
                  reason: err instanceof Error ? err.message : 'Ambiguous provider error',
                },
              })
              .where(eq(paymentTransactions.id, prep.attemptTxId));
          }
        })
        .catch(() => undefined);
      throw err;
    }

    await db.transaction(async (tx) => {
      await lockEntityInTx(tx, attemptScopeId);

      await tx
        .update(orderPayments)
        .set({ status: paymentResult.status })
        .where(eq(orderPayments.id, prep.paymentId));

      await tx
        .update(paymentTransactions)
        .set({
          provider: paymentResult.provider,
          providerTransactionId: paymentResult.providerTransactionId,
          status: paymentResult.status,
        })
        .where(eq(paymentTransactions.id, prep.attemptTxId));

      if (paymentResult.status === 'captured') {
        if (prep.bundle) {
          await tx
            .update(orderBundles)
            .set({ paymentStatus: 'captured', status: ORDER_STATUSES.CONFIRMED })
            .where(
              and(eq(orderBundles.id, prep.bundle.id), ne(orderBundles.paymentStatus, 'captured')),
            );
        }

        const updatedChildIds: string[] = [];
        for (const target of prep.targetOrders) {
          assertOrderTransition(target.status as OrderStatus, ORDER_STATUSES.CONFIRMED);
          // oxlint-disable-next-line eslint/no-await-in-loop
          const [updatedOrder] = await tx
            .update(orders)
            .set({ paymentStatus: 'captured', status: ORDER_STATUSES.CONFIRMED })
            .where(
              and(
                eq(orders.id, target.id),
                eq(orders.status, target.status),
                ne(orders.paymentStatus, 'captured'),
              ),
            )
            .returning();
          if (!updatedOrder) {
            throw new BadRequestException('Order status changed concurrently; please refresh');
          }
          updatedChildIds.push(updatedOrder.id);
          // oxlint-disable-next-line eslint/no-await-in-loop
          // oxlint-disable-next-line eslint/no-await-in-loop
          await tx.insert(orderStatusHistory).values({
            orderId: target.id,
            fromStatus: target.status,
            toStatus: ORDER_STATUSES.CONFIRMED,
            changedByUserId: identity.userId,
            reason: `Payment captured (${paymentResult.providerTransactionId})`,
          });
        }

        await deductCapturedInventoryInTx(tx, updatedChildIds);
        await clearSubmittedOrderCartLinesInTx(tx, prep.freshOrder.customerId, prep.targetOrders);
      }
    });

    if (paymentResult.status === 'captured') {
      try {
        await this.realtime.notifyOrderParties({
          orderId: prep.freshOrder.id,
          eventType: 'order.created',
          merchantTitle: `Order ${prep.freshOrder.orderNumber} Paid`,
          merchantBody: `Payment captured for order ${prep.freshOrder.orderNumber}. Tap to accept & prepare.`,
          payload: { status: ORDER_STATUSES.CONFIRMED, orderNumber: prep.freshOrder.orderNumber },
        });
      } catch {
        // Post-commit notification failure must not fail payment capture.
      }
    }

    return {
      orderId: prep.freshOrder.id,
      provider: paymentResult.provider,
      providerTransactionId: paymentResult.providerTransactionId,
      status: paymentResult.status,
      amount: prep.payableAmountStr,
      currency: prep.freshOrder.currency,
    };
  }

  @Post('orders/:orderId/cancel')
  async cancelCustomerOrder(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Body(new ZodValidationPipe(cancelOrderSchema))
    body: z.infer<typeof cancelOrderSchema> = {},
  ) {
    if (!identity.customerProfile) {
      throw new BadRequestException('Complete customer onboarding first');
    }
    const db = getDb();
    const [order] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);

    if (!order) {
      throw new NotFoundException('Order not found');
    }

    assertCustomerOwnership(identity, order.customerId);

    try {
      assertOrderTransition(order.status as OrderStatus, ORDER_STATUSES.CANCELLED);
    } catch (err) {
      throw new BadRequestException(
        err instanceof Error ? err.message : 'Order cannot be cancelled in its current status',
      );
    }

    const updated = await db.transaction(async (tx) => {
      await lockEntityInTx(tx, order.bundleId ?? order.id);

      const resolved = await resolveOrderPaymentTarget(tx, order);
      const targetOrders = resolved.targetOrders;
      const bundle = resolved.bundle;

      for (const target of targetOrders) {
        try {
          assertOrderTransition(target.status as OrderStatus, ORDER_STATUSES.CANCELLED);
        } catch (err) {
          throw new BadRequestException(
            err instanceof Error ? err.message : 'Order cannot be cancelled in its current status',
          );
        }
      }

      let primaryCancelled: typeof orders.$inferSelect | null = null;
      const wasCaptured = (bundle?.paymentStatus ?? order.paymentStatus) === 'captured';

      for (const target of targetOrders) {
        // oxlint-disable-next-line eslint/no-await-in-loop
        const [cancelled] = await tx
          .update(orders)
          .set({ status: ORDER_STATUSES.CANCELLED })
          .where(and(eq(orders.id, target.id), eq(orders.status, target.status)))
          .returning();

        if (!cancelled) {
          throw new BadRequestException('Order status changed concurrently; please refresh');
        }
        if (target.id === order.id) {
          primaryCancelled = cancelled;
        }

        // oxlint-disable-next-line eslint/no-await-in-loop
        await tx.insert(orderStatusHistory).values({
          orderId: target.id,
          fromStatus: target.status,
          toStatus: ORDER_STATUSES.CANCELLED,
          changedByUserId: identity.userId,
          reason: body?.reason ?? 'Cancelled by customer',
        });

        // oxlint-disable-next-line eslint/no-await-in-loop
        await restockOrReleaseOrderInventoryInTx(tx, target.id, wasCaptured);

        // Release single-use offer redemption so customer is not penalized on cancellation
        // oxlint-disable-next-line eslint/no-await-in-loop
        await tx.delete(offerRedemptions).where(eq(offerRedemptions.orderId, target.id));
      }

      if (bundle) {
        await tx
          .update(orderBundles)
          .set({ status: ORDER_STATUSES.CANCELLED })
          .where(eq(orderBundles.id, bundle.id));
        await tx
          .update(deliveryJobs)
          .set({ status: DELIVERY_JOB_STATUSES.CANCELLED })
          .where(
            and(
              eq(deliveryJobs.bundleId, bundle.id),
              eq(deliveryJobs.status, DELIVERY_JOB_STATUSES.PENDING_ASSIGNMENT),
            ),
          );
      } else {
        await tx
          .update(deliveryJobs)
          .set({ status: DELIVERY_JOB_STATUSES.CANCELLED })
          .where(
            and(
              eq(deliveryJobs.orderId, order.id),
              eq(deliveryJobs.status, DELIVERY_JOB_STATUSES.PENDING_ASSIGNMENT),
            ),
          );
      }

      if (wasCaptured) {
        const targetIds = targetOrders.map((t) => t.id);
        const existingRefunds = await tx
          .select({ amount: refunds.amount, status: refunds.status })
          .from(refunds)
          .where(inArray(refunds.orderId, targetIds));
        const alreadyRefunded = existingRefunds
          .filter((r) => r.status === 'processed' || r.status === 'pending')
          .reduce((sum, r) => sum + Number.parseFloat(r.amount), 0);
        const payableTotal = Number.parseFloat(bundle ? bundle.totalAmount : order.totalAmount);
        const remaining = roundMoney(Math.max(0, payableTotal - alreadyRefunded));

        if (remaining > 0) {
          const payment = resolved.orderPayment;
          const [refund] = await tx
            .insert(refunds)
            .values({
              orderId: order.id,
              orderPaymentId: payment?.id ?? null,
              amount: toMoneyString(remaining),
              reason: body?.reason ?? 'Customer cancelled order',
              status: 'processed',
              processedByUserId: identity.userId,
            })
            .returning();

          if (bundle) {
            await tx
              .update(orderBundles)
              .set({ paymentStatus: 'refunded' })
              .where(eq(orderBundles.id, bundle.id));
          }
          for (const target of targetOrders) {
            // oxlint-disable-next-line eslint/no-await-in-loop
            await tx
              .update(orders)
              .set({ paymentStatus: 'refunded' })
              .where(eq(orders.id, target.id));
          }

          if (payment) {
            await tx
              .update(orderPayments)
              .set({ status: 'refunded' })
              .where(eq(orderPayments.id, payment.id));
            await tx.insert(paymentTransactions).values({
              orderPaymentId: payment.id,
              provider: payment.provider,
              providerTransactionId: `ref_${refund.id}`,
              transactionType: 'refund',
              amount: toMoneyString(remaining),
              status: 'refunded',
            });
          }
        }
      }

      return primaryCancelled!;
    });

    try {
      await this.realtime.notifyOrderParties({
        orderId: updated.id,
        eventType: 'order.cancelled',
        merchantTitle: `Order ${updated.orderNumber} Cancelled`,
        merchantBody: `Customer cancelled order ${updated.orderNumber}.`,
        payload: { status: updated.status },
      });
    } catch {
      // Post-commit notification failure must not fail cancellation.
    }

    return updated;
  }

  @Patch('orders/:orderId/status')
  async transitionOrderStatus(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Body(new ZodValidationPipe(transitionOrderSchema))
    body: z.infer<typeof transitionOrderSchema>,
  ) {
    const db = getDb();
    const [order] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);

    if (!order) {
      throw new NotFoundException('Order not found');
    }

    const [orderStore] = await db
      .select({ brandId: stores.brandId })
      .from(stores)
      .where(eq(stores.id, order.storeId))
      .limit(1);

    assertMerchantAccess(identity, order.merchantAccountId, 'orders:fulfill', {
      storeId: order.storeId,
      brandId: orderStore?.brandId ?? null,
    });

    const MERCHANT_ALLOWED_STATUSES = new Set<OrderStatus>([
      ORDER_STATUSES.MERCHANT_ACCEPTED,
      ORDER_STATUSES.PREPARING,
      ORDER_STATUSES.READY_FOR_PICKUP,
      ORDER_STATUSES.CANCELLED,
    ]);
    if (!MERCHANT_ALLOWED_STATUSES.has(body.status)) {
      throw new BadRequestException(`Merchants cannot transition orders to "${body.status}"`);
    }

    try {
      assertOrderTransition(order.status as OrderStatus, body.status);
    } catch (err) {
      throw new BadRequestException(
        err instanceof Error ? err.message : 'Invalid order status transition',
      );
    }

    return db
      .transaction(async (tx) => {
        const [updated] = await tx
          .update(orders)
          .set({ status: body.status })
          .where(and(eq(orders.id, order.id), eq(orders.status, order.status)))
          .returning();

        if (!updated) {
          throw new BadRequestException('Order status changed concurrently; please refresh');
        }

        await tx.insert(orderStatusHistory).values({
          orderId: order.id,
          fromStatus: order.status,
          toStatus: body.status,
          changedByUserId: identity.userId,
          reason: body.reason ?? null,
        });

        if (body.status === ORDER_STATUSES.CANCELLED) {
          const wasCaptured = order.paymentStatus === 'captured';
          await restockOrReleaseOrderInventoryInTx(tx, order.id, wasCaptured);
          await tx.delete(offerRedemptions).where(eq(offerRedemptions.orderId, order.id));
          if (!order.bundleId) {
            await tx
              .update(deliveryJobs)
              .set({ status: DELIVERY_JOB_STATUSES.CANCELLED })
              .where(
                and(
                  eq(deliveryJobs.orderId, order.id),
                  eq(deliveryJobs.status, DELIVERY_JOB_STATUSES.PENDING_ASSIGNMENT),
                ),
              );
          }
          if (wasCaptured) {
            const existingRefunds = await tx
              .select({ amount: refunds.amount, status: refunds.status })
              .from(refunds)
              .where(eq(refunds.orderId, order.id));
            const alreadyRefunded = existingRefunds
              .filter((r) => r.status === 'processed' || r.status === 'pending')
              .reduce((sum, r) => sum + Number.parseFloat(r.amount), 0);
            const remaining = roundMoney(
              Math.max(0, Number.parseFloat(order.totalAmount) - alreadyRefunded),
            );
            if (remaining > 0) {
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
                  amount: toMoneyString(remaining),
                  reason: body.reason ?? 'Cancelled by merchant',
                  status: 'processed',
                  processedByUserId: identity.userId,
                })
                .returning();
              await tx
                .update(orders)
                .set({ paymentStatus: 'refunded' })
                .where(eq(orders.id, order.id));
              if (payment) {
                await tx.insert(paymentTransactions).values({
                  orderPaymentId: payment.id,
                  provider: payment.provider,
                  providerTransactionId: `ref_${refund.id}`,
                  transactionType: 'refund',
                  amount: toMoneyString(remaining),
                  status: 'refunded',
                });
              }
            }
          }
        }

        if (body.status === ORDER_STATUSES.READY_FOR_PICKUP && !order.bundleId) {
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
      })
      .then(async (updated) => {
        const statusLabels: Record<string, string> = {
          [ORDER_STATUSES.MERCHANT_ACCEPTED]: 'Merchant accepted your order!',
          [ORDER_STATUSES.PREPARING]: 'Your order is now being prepared.',
          [ORDER_STATUSES.READY_FOR_PICKUP]: 'Your order is packed and ready for driver pickup.',
          [ORDER_STATUSES.CANCELLED]: 'Your order was cancelled.',
        };

        await this.realtime.notifyOrderParties({
          orderId: updated.id,
          eventType: 'order.status_changed',
          customerTitle: `Order ${updated.orderNumber} Update`,
          customerBody: statusLabels[updated.status] ?? `Order status is now ${updated.status}`,
          payload: { status: updated.status },
        });

        if (updated.status === ORDER_STATUSES.READY_FOR_PICKUP && !updated.bundleId) {
          await this.realtime.broadcastToOnlinePartners({
            eventType: 'delivery.available',
            title: 'New Delivery Job Available',
            body: `Order ${updated.orderNumber} is ready for pickup.`,
            payload: { orderId: updated.id },
          });
        }

        return updated;
      });
  }

  @Patch('cart/items/:itemId')
  async updateCartItem(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param('itemId', ParseUUIDPipe) itemId: string,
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
        version: sql`${cartItems.version} + 1`,
      })
      .where(eq(cartItems.id, itemId))
      .returning();

    return updated;
  }

  @Delete('cart/items/:itemId')
  async removeCartItem(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param('itemId', ParseUUIDPipe) itemId: string,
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
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Body(new ZodValidationPipe(createRefundSchema))
    body: z.infer<typeof createRefundSchema>,
  ) {
    const db = getDb();
    const [order] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);

    if (!order) {
      throw new NotFoundException('Order not found');
    }

    const [refundStore] = await db
      .select({ brandId: stores.brandId })
      .from(stores)
      .where(eq(stores.id, order.storeId))
      .limit(1);

    assertMerchantAccess(identity, order.merchantAccountId, 'orders:refund', {
      storeId: order.storeId,
      brandId: refundStore?.brandId ?? null,
    });

    if (order.paymentStatus !== 'captured') {
      throw new BadRequestException('Only orders with captured payments can be refunded');
    }

    if (body.amount <= 0) {
      throw new BadRequestException('Refund amount must be positive');
    }

    return db.transaction(async (tx) => {
      await lockEntityInTx(tx, order.bundleId ?? order.id);

      const resolved = await resolveOrderPaymentTarget(tx, order);
      const targetOrders = resolved.targetOrders;
      const targetOrderIds = targetOrders.map((t) => t.id);
      const total = Number.parseFloat(
        resolved.bundle ? resolved.bundle.totalAmount : order.totalAmount,
      );

      const existingRefunds = await tx
        .select({ amount: refunds.amount, status: refunds.status })
        .from(refunds)
        .where(inArray(refunds.orderId, targetOrderIds));

      const alreadyRefunded = roundMoney(
        existingRefunds
          .filter((r) => r.status === 'processed')
          .reduce((sum, r) => sum + Number.parseFloat(r.amount), 0),
      );
      const remaining = roundMoney(Math.max(0, total - alreadyRefunded));

      if (body.amount > remaining) {
        throw new BadRequestException(
          `Refund amount exceeds remaining refundable balance (${toMoneyString(remaining)})`,
        );
      }

      const payment = resolved.orderPayment;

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

      if (roundMoney(alreadyRefunded + body.amount) >= total) {
        if (resolved.bundle) {
          await tx
            .update(orderBundles)
            .set({ paymentStatus: 'refunded' })
            .where(eq(orderBundles.id, resolved.bundle.id));
        }
        for (const target of targetOrders) {
          // oxlint-disable-next-line eslint/no-await-in-loop
          await tx
            .update(orders)
            .set({ paymentStatus: 'refunded' })
            .where(eq(orders.id, target.id));
        }
        if (payment) {
          await tx
            .update(orderPayments)
            .set({ status: 'refunded' })
            .where(eq(orderPayments.id, payment.id));
        }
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
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Body(new ZodValidationPipe(createReviewSchema))
    body: z.infer<typeof createReviewSchema>,
  ) {
    const db = getDb();
    const [order] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);

    if (!order) {
      throw new NotFoundException('Order not found');
    }

    assertCustomerOwnership(identity, order.customerId);

    if (order.status !== ORDER_STATUSES.DELIVERED) {
      throw new BadRequestException('Only delivered orders can be reviewed');
    }

    try {
      const [review] = await db.transaction(async (tx) => {
        const [inserted] = await tx
          .insert(customerReviews)
          .values({
            customerId: order.customerId,
            storeId: order.storeId,
            orderId: order.id,
            rating: body.rating,
            comment: body.comment ?? null,
          })
          .returning();

        const [agg] = await tx
          .select({
            avgRating: sql<number>`coalesce(avg(${customerReviews.rating}), 0)::float`,
            totalCount: sql<number>`count(*)::int`,
          })
          .from(customerReviews)
          .where(eq(customerReviews.storeId, order.storeId));

        if (agg) {
          await tx
            .update(stores)
            .set({
              ratingAverage: Math.round(agg.avgRating * 100) / 100,
              ratingCount: agg.totalCount,
            })
            .where(eq(stores.id, order.storeId));
        }

        return [inserted];
      });

      return review;
    } catch (err) {
      if (isUniqueViolation(err)) {
        throw new BadRequestException('This order has already been reviewed');
      }
      throw err;
    }
  }

  @Post('parcels/estimate')
  async estimateParcel(
    @Body(new ZodValidationPipe(parcelEstimateSchema))
    body: z.infer<typeof parcelEstimateSchema>,
  ) {
    const distKm = haversineDistanceKm(
      { latitude: body.pickupLatitude, longitude: body.pickupLongitude },
      { latitude: body.dropoffLatitude, longitude: body.dropoffLongitude },
    );
    if (distKm > MAX_PARCEL_DISTANCE_KM) {
      throw new BadRequestException(
        `Parcel distance (${distKm.toFixed(1)} km) exceeds maximum supported range (${MAX_PARCEL_DISTANCE_KM} km)`,
      );
    }
    const quote = computeParcelFee(distKm, body.packageSize);
    return {
      ...quote,
      packageSize: body.packageSize,
      estimatedFee: toMoneyString(quote.fee),
      currency: 'INR',
    };
  }

  @Post('parcels/request')
  async requestParcelDelivery(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Body(new ZodValidationPipe(createParcelSchema))
    body: z.infer<typeof createParcelSchema>,
  ) {
    if (!identity.customerProfile) {
      throw new BadRequestException('Customer profile required');
    }
    const customerId = identity.customerProfile.id;
    const db = getDb();
    const env = getServerEnv();
    const distKm = haversineDistanceKm(
      { latitude: body.pickupLatitude, longitude: body.pickupLongitude },
      { latitude: body.dropoffLatitude, longitude: body.dropoffLongitude },
    );
    if (distKm > MAX_PARCEL_DISTANCE_KM) {
      throw new BadRequestException(
        `Parcel distance (${distKm.toFixed(1)} km) exceeds maximum supported range (${MAX_PARCEL_DISTANCE_KM} km)`,
      );
    }

    const scopedKey = body.idempotencyKey
      ? scopeIdempotencyKey(customerId, body.idempotencyKey)
      : undefined;

    if (scopedKey) {
      const [existingJob] = await db
        .select()
        .from(deliveryJobs)
        .where(eq(deliveryJobs.idempotencyKey, scopedKey))
        .limit(1);
      if (existingJob) {
        if (existingJob.customerId !== customerId) {
          throw new ForbiddenException('Parcel does not belong to you');
        }
        return {
          deliveryJob: existingJob,
          estimatedFee:
            existingJob.feeAmount ?? toMoneyString(computeParcelFee(distKm, body.packageSize).fee),
          estimatedMinutes: Math.max(15, Math.round(distKm * 3.5 + 10)),
          packageSize: body.packageSize,
          currency: existingJob.currency,
        };
      }
    }

    const quote = computeParcelFee(distKm, body.packageSize);
    const paymentResult =
      body.paymentMethod === 'cod'
        ? {
            provider: 'cod',
            providerTransactionId: `cod_pcl_${customerId.slice(0, 6)}_${Date.now()}`,
            status: 'pending' as const,
            amount: quote.fee,
            currency: 'INR',
          }
        : await createMockOrProviderPaymentIntent(env.PAYMENT_PROVIDER, {
            amount: quote.fee,
            referenceId: `PCL_${customerId.slice(0, 6)}`,
            idempotencyKey: scopedKey ?? `pcl_${customerId}_${Date.now()}`,
            customerUserId: identity.userId,
          });
    if (paymentResult.status === 'failed') {
      throw new BadRequestException('Parcel payment failed');
    }

    const created = await db.transaction(async (tx) => {
      const [job] = await tx
        .insert(deliveryJobs)
        .values({
          customerId,
          status: DELIVERY_JOB_STATUSES.PENDING_ASSIGNMENT,
          pickupLatitude: body.pickupLatitude,
          pickupLongitude: body.pickupLongitude,
          dropoffLatitude: body.dropoffLatitude,
          dropoffLongitude: body.dropoffLongitude,
          estimatedDistanceKm: quote.distanceKm,
          feeAmount: toMoneyString(quote.fee),
          paymentMethod: body.paymentMethod,
          paymentStatus: paymentResult.status,
          recipientName: body.recipientName,
          recipientPhone: body.recipientPhone,
          idempotencyKey: scopedKey ?? null,
          payoutAmount: toMoneyString(quote.driverPayout),
          currency: 'INR',
        })
        .returning();

      await tx.insert(deliveryStops).values([
        {
          deliveryJobId: job.id,
          stopType: DELIVERY_STOP_TYPES.PICKUP,
          sequence: 1,
          addressLabel: `Parcel Pickup (${body.packageSize}): ${body.pickupAddress}`,
          latitude: body.pickupLatitude,
          longitude: body.pickupLongitude,
          status: DELIVERY_STOP_STATUSES.PENDING,
        },
        {
          deliveryJobId: job.id,
          stopType: DELIVERY_STOP_TYPES.DROPOFF,
          sequence: 2,
          addressLabel: `Parcel Dropoff: ${body.dropoffAddress}`,
          latitude: body.dropoffLatitude,
          longitude: body.dropoffLongitude,
          status: DELIVERY_STOP_STATUSES.PENDING,
        },
      ]);

      await tx.insert(deliveryTrackingEvents).values({
        deliveryJobId: job.id,
        status: DELIVERY_JOB_STATUSES.PENDING_ASSIGNMENT,
        latitude: body.pickupLatitude,
        longitude: body.pickupLongitude,
        note: `parcel_size:${body.packageSize}|${body.packageDescription ?? ''}`,
      });

      return job;
    });

    try {
      await this.realtime.notifyUser({
        userId: identity.userId,
        appId: APP_IDS.CUSTOMER,
        eventType: 'parcel.requested',
        title: 'Parcel Delivery Requested',
        body: `Finding a nearby AllGo partner for your ${body.packageSize} parcel to ${body.dropoffAddress}.`,
        payload: {
          deliveryJobId: created.id,
          estimatedFee: toMoneyString(quote.fee),
          estimatedMinutes: quote.estimatedMinutes,
        },
      });

      await this.realtime.broadcastToOnlinePartners({
        eventType: 'delivery.available',
        title: 'New Parcel Delivery Available',
        body: `${body.packageSize.toUpperCase()} parcel (${quote.distanceKm.toFixed(1)} km) • Payout ₹${toMoneyString(quote.driverPayout)}`,
        payload: {
          deliveryJobId: created.id,
          type: 'parcel',
          estimatedDistanceKm: quote.distanceKm,
        },
      });
    } catch {
      // Post-commit notification failure must not fail parcel creation.
    }

    return {
      deliveryJob: created,
      estimatedFee: toMoneyString(quote.fee),
      estimatedMinutes: quote.estimatedMinutes,
      packageSize: body.packageSize,
      currency: 'INR',
    };
  }

  @Get('parcels/mine')
  async listMyParcels(@CurrentIdentity() identity: AuthenticatedIdentity) {
    if (!identity.customerProfile) {
      return [];
    }
    const db = getDb();
    const jobs = await db
      .select()
      .from(deliveryJobs)
      .where(
        and(
          eq(deliveryJobs.customerId, identity.customerProfile.id),
          isNull(deliveryJobs.orderId),
          isNull(deliveryJobs.bundleId),
        ),
      )
      .orderBy(desc(deliveryJobs.createdAt))
      .limit(25);

    const results = [];
    for (const job of jobs) {
      // oxlint-disable-next-line eslint/no-await-in-loop
      const stops = await db
        .select()
        .from(deliveryStops)
        .where(eq(deliveryStops.deliveryJobId, job.id));

      let driver: {
        name: string;
        latitude: number | null;
        longitude: number | null;
      } | null = null;

      if (job.partnerId) {
        // oxlint-disable-next-line eslint/no-await-in-loop
        const [partner] = await db
          .select({
            name: mobilityPartnerProfiles.fullName,
            latitude: partnerAvailability.currentLatitude,
            longitude: partnerAvailability.currentLongitude,
          })
          .from(mobilityPartnerProfiles)
          .leftJoin(
            partnerAvailability,
            eq(partnerAvailability.partnerId, mobilityPartnerProfiles.id),
          )
          .where(eq(mobilityPartnerProfiles.id, job.partnerId))
          .limit(1);
        if (partner) {
          driver = {
            name: partner.name,
            latitude: partner.latitude ?? null,
            longitude: partner.longitude ?? null,
          };
        }
      }

      results.push({
        id: job.id,
        status: job.status,
        estimatedDistanceKm: job.estimatedDistanceKm,
        feeAmount: job.feeAmount,
        paymentStatus: job.paymentStatus,
        recipientName: job.recipientName,
        recipientPhone: job.recipientPhone,
        payoutAmount: job.payoutAmount,
        currency: job.currency,
        pickupAddress:
          stops.find((s) => s.stopType === DELIVERY_STOP_TYPES.PICKUP)?.addressLabel ?? '',
        dropoffAddress:
          stops.find((s) => s.stopType === DELIVERY_STOP_TYPES.DROPOFF)?.addressLabel ?? '',
        createdAt: job.createdAt.toISOString(),
        driver,
      });
    }

    return results;
  }

  @Get('parcels/:id')
  async getParcelById(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    if (!identity.customerProfile) {
      throw new BadRequestException('Customer profile required');
    }
    const db = getDb();
    const [job] = await db
      .select()
      .from(deliveryJobs)
      .where(
        and(eq(deliveryJobs.id, id), isNull(deliveryJobs.orderId), isNull(deliveryJobs.bundleId)),
      )
      .limit(1);

    if (!job) {
      throw new NotFoundException('Parcel delivery not found');
    }
    if (job.customerId !== identity.customerProfile.id) {
      throw new ForbiddenException('Parcel does not belong to you');
    }

    const stops = await db
      .select()
      .from(deliveryStops)
      .where(eq(deliveryStops.deliveryJobId, job.id));

    return {
      ...job,
      pickupAddress:
        stops.find((s) => s.stopType === DELIVERY_STOP_TYPES.PICKUP)?.addressLabel ?? '',
      dropoffAddress:
        stops.find((s) => s.stopType === DELIVERY_STOP_TYPES.DROPOFF)?.addressLabel ?? '',
    };
  }

  @Post('parcels/:id/cancel')
  async cancelParcel(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    if (!identity.customerProfile) {
      throw new BadRequestException('Customer profile required');
    }
    const db = getDb();
    const [job] = await db
      .select()
      .from(deliveryJobs)
      .where(
        and(eq(deliveryJobs.id, id), isNull(deliveryJobs.orderId), isNull(deliveryJobs.bundleId)),
      )
      .limit(1);

    if (!job) {
      throw new NotFoundException('Parcel delivery not found');
    }
    if (job.customerId !== identity.customerProfile.id) {
      throw new ForbiddenException('Parcel does not belong to you');
    }
    if (
      !canTransitionDeliveryJob(job.status as DeliveryJobStatus, DELIVERY_JOB_STATUSES.CANCELLED)
    ) {
      throw new BadRequestException(`Parcel cannot be cancelled from status "${job.status}"`);
    }

    const [cancelled] = await db.transaction(async (tx) => {
      const [updated] = await tx
        .update(deliveryJobs)
        .set({
          status: DELIVERY_JOB_STATUSES.CANCELLED,
          ...(job.paymentStatus === 'captured' ? { paymentStatus: 'refunded' } : {}),
        })
        .where(and(eq(deliveryJobs.id, job.id), eq(deliveryJobs.status, job.status)))
        .returning();

      if (!updated) {
        throw new BadRequestException('Parcel status changed concurrently; please refresh');
      }

      await tx.insert(deliveryTrackingEvents).values({
        deliveryJobId: job.id,
        status: DELIVERY_JOB_STATUSES.CANCELLED,
        latitude: job.pickupLatitude,
        longitude: job.pickupLongitude,
        note:
          job.paymentStatus === 'captured'
            ? 'Cancelled by customer (payment marked refunded)'
            : 'Cancelled by customer',
      });

      return [updated];
    });

    if (job.partnerId) {
      try {
        const [partner] = await db
          .select({ userId: mobilityPartnerProfiles.userId })
          .from(mobilityPartnerProfiles)
          .where(eq(mobilityPartnerProfiles.id, job.partnerId))
          .limit(1);
        if (partner) {
          await this.realtime.notifyUser({
            userId: partner.userId,
            appId: APP_IDS.DRIVER,
            eventType: 'parcel.cancelled',
            title: 'Parcel Delivery Cancelled',
            body: 'The customer cancelled this parcel delivery.',
            payload: { deliveryJobId: job.id },
          });
        }
      } catch {
        // Post-commit notification failure must not fail parcel cancellation.
      }
    }

    return cancelled;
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
    const secret =
      env.PAYMENT_WEBHOOK_SECRET || (env.NODE_ENV === 'test' ? 'allgo-dev-webhook-secret' : '');
    if (!secret) {
      throw new UnauthorizedException('Payment webhook secret is not configured');
    }

    const rawPayload = req.rawBody ? req.rawBody.toString('utf8') : JSON.stringify(body);

    if (!signature || !verifyWebhookSignature(rawPayload, signature, secret)) {
      throw new UnauthorizedException('Invalid webhook signature');
    }

    if (provider !== env.PAYMENT_PROVIDER) {
      throw new BadRequestException(`Unsupported payment provider: ${provider}`);
    }

    const db = getDb();
    return db.transaction(async (tx) => {
      const [existingTx] = await tx
        .select({ id: paymentTransactions.id })
        .from(paymentTransactions)
        .where(eq(paymentTransactions.providerTransactionId, body.providerTransactionId))
        .limit(1);

      if (existingTx) {
        return { received: true, deduplicated: true };
      }

      let orderPaymentId: string | null = null;

      if (body.orderId) {
        const [initialOrder] = await tx
          .select()
          .from(orders)
          .where(eq(orders.id, body.orderId))
          .limit(1);

        if (!initialOrder) {
          throw new NotFoundException('Order not found');
        }

        await lockEntityInTx(tx, initialOrder.bundleId ?? initialOrder.id);

        // Re-read under lock so concurrent webhooks observe committed state
        const [order] = await tx.select().from(orders).where(eq(orders.id, body.orderId)).limit(1);
        if (!order) {
          throw new NotFoundException('Order not found');
        }

        const { targetOrders, bundle, orderPayment } = await resolveOrderPaymentTarget(tx, order);
        const expectedAmount = bundle ? bundle.totalAmount : order.totalAmount;

        if (body.amount === undefined || toMoneyString(body.amount) !== expectedAmount) {
          throw new BadRequestException('Webhook amount does not match order total');
        }

        orderPaymentId = orderPayment?.id ?? null;

        if (body.status === 'captured') {
          if (order.paymentStatus === 'captured' || order.paymentStatus === 'refunded') {
            return { received: true, deduplicated: true };
          }

          if (bundle) {
            await tx
              .update(orderBundles)
              .set({ paymentStatus: 'captured', status: ORDER_STATUSES.CONFIRMED })
              .where(
                and(
                  eq(orderBundles.id, bundle.id),
                  ne(orderBundles.paymentStatus, 'captured'),
                  ne(orderBundles.paymentStatus, 'refunded'),
                ),
              );
          }

          const capturedOrderIds: string[] = [];
          for (const target of targetOrders) {
            if (target.paymentStatus === 'captured' || target.paymentStatus === 'refunded') {
              continue;
            }
            assertOrderTransition(target.status as OrderStatus, ORDER_STATUSES.CONFIRMED);
            // oxlint-disable-next-line eslint/no-await-in-loop
            const [updatedTarget] = await tx
              .update(orders)
              .set({
                paymentStatus: 'captured',
                status: ORDER_STATUSES.CONFIRMED,
              })
              .where(
                and(
                  eq(orders.id, target.id),
                  ne(orders.paymentStatus, 'captured'),
                  ne(orders.paymentStatus, 'refunded'),
                ),
              )
              .returning();

            if (!updatedTarget) {
              continue;
            }

            // oxlint-disable-next-line eslint/no-await-in-loop
            // oxlint-disable-next-line eslint/no-await-in-loop
          await tx.insert(orderStatusHistory).values({
              orderId: target.id,
              fromStatus: target.status,
              toStatus: ORDER_STATUSES.CONFIRMED,
              reason: `Payment captured (${body.providerTransactionId})`,
            });
            capturedOrderIds.push(target.id);
          }

          if (capturedOrderIds.length > 0) {
            await deductCapturedInventoryInTx(tx, capturedOrderIds);
            await clearSubmittedOrderCartLinesInTx(
              tx,
              order.customerId,
              targetOrders.filter((t) => capturedOrderIds.includes(t.id)),
            );
          }
        } else if (body.status === 'failed') {
          if (order.paymentStatus === 'captured' || order.paymentStatus === 'refunded') {
            return { received: true, deduplicated: true };
          }
          if (order.status === ORDER_STATUSES.CANCELLED) {
            return { received: true, deduplicated: true };
          }

          if (bundle) {
            await tx
              .update(orderBundles)
              .set({ paymentStatus: 'failed', status: ORDER_STATUSES.CANCELLED })
              .where(
                and(
                  eq(orderBundles.id, bundle.id),
                  ne(orderBundles.paymentStatus, 'captured'),
                  ne(orderBundles.paymentStatus, 'refunded'),
                ),
              );
            await tx
              .update(deliveryJobs)
              .set({ status: DELIVERY_JOB_STATUSES.CANCELLED })
              .where(eq(deliveryJobs.bundleId, bundle.id));
          }

          for (const target of targetOrders) {
            if (
              target.status === ORDER_STATUSES.CANCELLED ||
              target.paymentStatus === 'captured' ||
              target.paymentStatus === 'refunded'
            ) {
              continue;
            }
            assertOrderTransition(target.status as OrderStatus, ORDER_STATUSES.CANCELLED);
            // oxlint-disable-next-line eslint/no-await-in-loop
            const [updatedTarget] = await tx
              .update(orders)
              .set({
                paymentStatus: 'failed',
                status: ORDER_STATUSES.CANCELLED,
              })
              .where(
                and(
                  eq(orders.id, target.id),
                  eq(orders.status, target.status),
                  ne(orders.paymentStatus, 'captured'),
                ),
              )
              .returning();

            if (!updatedTarget) {
              continue;
            }

            // oxlint-disable-next-line eslint/no-await-in-loop
            // oxlint-disable-next-line eslint/no-await-in-loop
          await tx.insert(orderStatusHistory).values({
              orderId: target.id,
              fromStatus: target.status,
              toStatus: ORDER_STATUSES.CANCELLED,
              reason: `Payment failed (${body.providerTransactionId})`,
            });

            // oxlint-disable-next-line eslint/no-await-in-loop
            await restockOrReleaseOrderInventoryInTx(tx, target.id, false);
          }
        } else {
          if (order.paymentStatus === 'captured' || order.paymentStatus === 'refunded') {
            return { received: true, deduplicated: true };
          }
          if (bundle) {
            await tx
              .update(orderBundles)
              .set({ paymentStatus: body.status })
              .where(eq(orderBundles.id, bundle.id));
          }
          for (const target of targetOrders) {
            // oxlint-disable-next-line eslint/no-await-in-loop
            await tx
              .update(orders)
              .set({ paymentStatus: body.status })
              .where(eq(orders.id, target.id));
          }
        }

        if (orderPaymentId) {
          await tx
            .update(orderPayments)
            .set({ status: body.status })
            .where(eq(orderPayments.id, orderPaymentId));
        }
      }

      const [insertedTx] = await tx
        .insert(paymentTransactions)
        .values({
          orderPaymentId,
          provider,
          providerTransactionId: body.providerTransactionId,
          transactionType: body.status === 'refunded' ? 'refund' : 'charge',
          amount: toMoneyString(body.amount ?? 0),
          status: body.status,
          rawPayload: body.rawPayload ?? null,
        })
        .onConflictDoNothing()
        .returning();

      if (!insertedTx) {
        return { received: true, deduplicated: true };
      }

      return { received: true, deduplicated: false };
    });
  }
}
