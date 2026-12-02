import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ROLES } from '@org/constants';
import { buildPaginationArgs, PrismaService, toPaginatedResult } from '@org/database';
import type { UserRole } from '@org/types';
import type { CreateProductInput, ProductFilterInput, UpdateProductInput } from '@org/validation';

@Injectable()
export class ProductsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(filter: Partial<ProductFilterInput>) {
    const { skip, take, page, limit } = buildPaginationArgs(filter);
    const where = {
      ...(filter.merchantId ? { merchantId: filter.merchantId } : {}),
      ...(filter.isAvailable !== undefined ? { isAvailable: filter.isAvailable } : {}),
      ...(filter.search ? { name: { contains: filter.search, mode: 'insensitive' as const } } : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.product.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.product.count({ where }),
    ]);

    return toPaginatedResult(items, total, page, limit);
  }

  async create(actorId: string, actorRole: UserRole, input: CreateProductInput) {
    const merchant = await this.prisma.merchant.findUnique({ where: { id: input.merchantId } });
    if (!merchant) {
      throw new NotFoundException('Merchant not found');
    }
    if (actorRole !== ROLES.ADMIN && merchant.ownerId !== actorId) {
      throw new ForbiddenException('You do not own this merchant');
    }

    return this.prisma.product.create({
      data: {
        merchantId: input.merchantId,
        name: input.name,
        description: input.description ?? null,
        priceCents: input.priceCents,
        isAvailable: input.isAvailable,
      },
    });
  }

  async update(productId: string, actorId: string, actorRole: UserRole, input: UpdateProductInput) {
    const product = await this.prisma.product.findUnique({
      where: { id: productId },
      include: { merchant: true },
    });
    if (!product) {
      throw new NotFoundException('Product not found');
    }
    if (actorRole !== ROLES.ADMIN && product.merchant.ownerId !== actorId) {
      throw new ForbiddenException('You do not own this product');
    }

    return this.prisma.product.update({
      where: { id: productId },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.priceCents !== undefined ? { priceCents: input.priceCents } : {}),
        ...(input.isAvailable !== undefined ? { isAvailable: input.isAvailable } : {}),
      },
    });
  }
}
