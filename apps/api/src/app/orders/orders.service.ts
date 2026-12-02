import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { canTransitionOrderStatus, ROLES } from '@org/constants';
import { buildPaginationArgs, OrderStatus, PrismaService, toPaginatedResult } from '@org/database';
import type { OrderStatus as SharedOrderStatus, UserRole } from '@org/types';
import { calculateOrderPricing } from '@org/utils';
import type { CreateOrderInput, OrderFilterInput, UpdateOrderStatusInput } from '@org/validation';

@Injectable()
export class OrdersService {
  constructor(private readonly prisma: PrismaService) {}

  async create(customerId: string, input: CreateOrderInput) {
    const productIds = input.items.map((item) => item.productId);
    const dbProducts = await this.prisma.product.findMany({
      where: {
        id: { in: productIds },
        merchantId: input.merchantId,
      },
    });

    const productMap = new Map(
      dbProducts.map((p) => [
        p.id,
        {
          id: p.id,
          name: p.name,
          priceCents: p.priceCents,
          taxRatePercent: p.taxRatePercent,
          isAvailable: p.isAvailable,
        },
      ]),
    );

    let pricing;
    try {
      pricing = calculateOrderPricing({
        items: input.items,
        products: productMap,
      });
    } catch (error) {
      throw new BadRequestException(error instanceof Error ? error.message : 'Invalid order items');
    }

    return this.prisma.order.create({
      data: {
        customerId,
        merchantId: input.merchantId,
        deliveryAddress: input.deliveryAddress,
        subtotalCents: pricing.itemsSubtotalCents,
        taxCents: pricing.taxAmountCents,
        deliveryFeeCents: pricing.deliveryFeeCents,
        platformFeeCents: pricing.platformFeeCents,
        discountCents: pricing.discountCents,
        totalCents: pricing.finalTotalCents,
        items: {
          create: pricing.itemBreakdowns.map((item) => ({
            productId: item.productId,
            quantity: item.quantity,
            unitPriceCents: item.unitPriceCents,
          })),
        },
      },
      include: { items: true },
    });
  }

  async list(actorId: string, actorRole: UserRole, filter: Partial<OrderFilterInput>) {
    const { skip, take, page, limit } = buildPaginationArgs(filter);

    const where = {
      ...(actorRole === ROLES.CUSTOMER ? { customerId: actorId } : {}),
      ...(actorRole === ROLES.DRIVER ? { driverId: actorId } : {}),
      ...(filter.merchantId ? { merchantId: filter.merchantId } : {}),
      ...(filter.status ? { status: filter.status as OrderStatus } : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.order.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: 'desc' },
        include: { items: true },
      }),
      this.prisma.order.count({ where }),
    ]);

    return toPaginatedResult(items, total, page, limit);
  }

  async updateStatus(orderId: string, input: UpdateOrderStatusInput) {
    const order = await this.prisma.order.findUnique({ where: { id: orderId } });
    if (!order) {
      throw new NotFoundException('Order not found');
    }

    const fromStatus = order.status as SharedOrderStatus;
    const toStatus = input.status as SharedOrderStatus;
    if (fromStatus !== toStatus && !canTransitionOrderStatus(fromStatus, toStatus)) {
      throw new BadRequestException(`Cannot transition order from ${fromStatus} to ${toStatus}`);
    }

    return this.prisma.order.update({
      where: { id: orderId },
      data: {
        status: input.status as OrderStatus,
        ...(input.driverId !== undefined ? { driverId: input.driverId } : {}),
      },
      include: { items: true },
    });
  }
}
