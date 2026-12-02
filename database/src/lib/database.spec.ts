import { ConfigService } from '@nestjs/config';
import { describe, expect, it, vi } from 'vitest';
import {
  buildPaginationArgs,
  DatabaseModule,
  getPrismaConflictTarget,
  isPrismaKnownError,
  OrderStatus,
  PRISMA_ERROR_CODES,
  PrismaService,
  Role,
  toPaginatedResult,
} from '../index';

describe('@org/database', () => {
  it('exports Prisma enums Role and OrderStatus', () => {
    expect(Role.CUSTOMER).toBe('CUSTOMER');
    expect(Role.MERCHANT).toBe('MERCHANT');
    expect(Role.DRIVER).toBe('DRIVER');
    expect(Role.ADMIN).toBe('ADMIN');

    expect(OrderStatus.PENDING).toBe('PENDING');
    expect(OrderStatus.DELIVERED).toBe('DELIVERED');
    expect(OrderStatus.CANCELLED).toBe('CANCELLED');
  });

  it('marks DatabaseModule as a Global module exporting PrismaService', () => {
    const isGlobal = Reflect.getMetadata('__module:global__', DatabaseModule);
    const exportsMeta = Reflect.getMetadata('exports', DatabaseModule);
    expect(isGlobal).toBe(true);
    expect(exportsMeta).toContain(PrismaService);
  });

  it('throws when DATABASE_URL is missing in ConfigService', () => {
    const config = new ConfigService({});
    expect(() => new PrismaService(config)).toThrow();
  });

  it('constructs PrismaService with DATABASE_URL and delegates lifecycle hooks', async () => {
    const config = new ConfigService({
      DATABASE_URL: 'postgresql://allgo:allgo@localhost:5432/allgo?schema=public',
    });
    const service = new PrismaService(config);

    const connectSpy = vi.spyOn(service, '$connect').mockResolvedValue(undefined);
    const disconnectSpy = vi.spyOn(service, '$disconnect').mockResolvedValue(undefined);

    await service.onModuleInit();
    await service.onModuleDestroy();

    expect(connectSpy).toHaveBeenCalledTimes(1);
    expect(disconnectSpy).toHaveBeenCalledTimes(1);
  });

  it('detects Prisma known request errors and conflict targets', () => {
    const uniqueErr = {
      code: PRISMA_ERROR_CODES.UNIQUE_CONSTRAINT,
      meta: { target: ['email'] },
      message: 'Unique constraint failed',
    };

    expect(isPrismaKnownError(uniqueErr)).toBe(true);
    expect(isPrismaKnownError(uniqueErr, PRISMA_ERROR_CODES.UNIQUE_CONSTRAINT)).toBe(true);
    expect(isPrismaKnownError(uniqueErr, PRISMA_ERROR_CODES.RECORD_NOT_FOUND)).toBe(false);
    expect(getPrismaConflictTarget(uniqueErr)).toBe('email');
    expect(isPrismaKnownError(new Error('generic'))).toBe(false);
  });

  it('builds Prisma pagination args and paginated responses', () => {
    expect(buildPaginationArgs({ page: 2, limit: 15 })).toEqual({
      skip: 15,
      take: 15,
      page: 2,
      limit: 15,
    });

    expect(toPaginatedResult([{ id: '1' }], 31, 2, 15)).toEqual({
      items: [{ id: '1' }],
      meta: {
        page: 2,
        limit: 15,
        total: 31,
        totalPages: 3,
        hasNextPage: true,
        hasPreviousPage: true,
      },
    });
  });
});
