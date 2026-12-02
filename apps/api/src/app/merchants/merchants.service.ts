import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ROLES } from '@org/constants';
import { buildPaginationArgs, PrismaService, toPaginatedResult } from '@org/database';
import type { PaginationQuery, UserRole } from '@org/types';
import type { CreateMerchantInput, UpdateMerchantInput } from '@org/validation';

@Injectable()
export class MerchantsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query?: Partial<PaginationQuery>) {
    const { skip, take, page, limit } = buildPaginationArgs(query);
    const [items, total] = await Promise.all([
      this.prisma.merchant.findMany({
        skip,
        take,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.merchant.count(),
    ]);
    return toPaginatedResult(items, total, page, limit);
  }

  async create(ownerId: string, input: CreateMerchantInput) {
    return this.prisma.merchant.create({
      data: {
        ownerId,
        name: input.name,
        address: input.address,
        isOpen: input.isOpen,
      },
    });
  }

  async update(
    merchantId: string,
    actorId: string,
    actorRole: UserRole,
    input: UpdateMerchantInput,
  ) {
    const merchant = await this.prisma.merchant.findUnique({ where: { id: merchantId } });
    if (!merchant) {
      throw new NotFoundException('Merchant not found');
    }
    if (actorRole !== ROLES.ADMIN && merchant.ownerId !== actorId) {
      throw new ForbiddenException('You do not own this merchant');
    }

    return this.prisma.merchant.update({
      where: { id: merchantId },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.address !== undefined ? { address: input.address } : {}),
        ...(input.isOpen !== undefined ? { isOpen: input.isOpen } : {}),
      },
    });
  }
}
