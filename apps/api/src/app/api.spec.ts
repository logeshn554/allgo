import {
  ArgumentsHost,
  BadRequestException,
  ExecutionContext,
  ForbiddenException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ERROR_CODES, ROLES } from '@org/constants';
import { PRISMA_ERROR_CODES } from '@org/database';
import { createProductSchema } from '@org/validation';
import { cleanupOpenApiDoc, createZodDto } from 'nestjs-zod';
import { describe, expect, it, vi } from 'vitest';
import { AllExceptionsFilter, AppZodValidationPipe, JwtAuthGuard, RolesGuard } from '../common';
import { envSchema } from '../config';
import { JwtStrategy } from './auth/strategies/jwt.strategy';
import { HealthController } from './health.controller';

class CreateProductDto extends createZodDto(createProductSchema) {}

describe('API configuration and common primitives', () => {
  it('validates envSchema with defaults and coercion', () => {
    const parsed = envSchema.parse({
      DATABASE_URL: 'postgresql://allgo:allgo@localhost:5432/allgo',
      PORT: '4000',
      SWAGGER_ENABLED: 'false',
    });

    expect(parsed.PORT).toBe(4000);
    expect(parsed.SWAGGER_ENABLED).toBe(false);
    expect(parsed.REDIS_URL).toBe('redis://localhost:6379');
  });

  it('validates createZodDto payloads via AppZodValidationPipe', () => {
    const pipe = new AppZodValidationPipe();
    const valid = pipe.transform(
      {
        merchantId: '550e8400-e29b-41d4-a716-446655440000',
        name: 'Burger',
        priceCents: 1299,
      },
      { type: 'body', metatype: CreateProductDto },
    );

    expect(valid).toEqual({
      merchantId: '550e8400-e29b-41d4-a716-446655440000',
      name: 'Burger',
      priceCents: 1299,
      isAvailable: true,
    });

    try {
      pipe.transform({ name: '' }, { type: 'body', metatype: CreateProductDto });
      expect.unreachable('Should have thrown BadRequestException');
    } catch (error) {
      expect(error).toBeInstanceOf(BadRequestException);
      const response = (error as BadRequestException).getResponse() as {
        code: string;
        issues: Array<{ path: string; message: string }>;
      };
      expect(response.code).toBe(ERROR_CODES.VALIDATION_ERROR);
      expect(response.issues.length).toBeGreaterThan(0);
    }
  });

  it('runs cleanupOpenApiDoc cleanly on Swagger documents', () => {
    const cleaned = cleanupOpenApiDoc({
      openapi: '3.0.0',
      info: { title: 'Allgo API', version: '1.0' },
      paths: {},
      components: { schemas: {} },
    });

    expect(cleaned.info.title).toBe('Allgo API');
  });

  it('normalizes HttpException and Prisma errors in AllExceptionsFilter', () => {
    const filter = new AllExceptionsFilter();
    const status = vi.fn().mockReturnThis();
    const json = vi.fn();
    const host = {
      switchToHttp: () => ({
        getResponse: () => ({ status, json }),
        getRequest: () => ({
          url: '/api/users',
          method: 'POST',
          headers: { 'x-request-id': 'req-123' },
        }),
      }),
    } as unknown as ArgumentsHost;

    filter.catch(
      {
        code: PRISMA_ERROR_CODES.UNIQUE_CONSTRAINT,
        meta: { target: ['email'] },
        message: 'Unique constraint failed',
      },
      host,
    );

    expect(status).toHaveBeenCalledWith(409);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 409,
        code: ERROR_CODES.CONFLICT,
        path: '/api/users',
        requestId: 'req-123',
      }),
    );
  });

  it('enforces @Roles metadata in RolesGuard', () => {
    const reflector = {
      getAllAndOverride: vi.fn().mockReturnValueOnce(false).mockReturnValueOnce([ROLES.ADMIN]),
    } as unknown as Reflector;

    const guard = new RolesGuard(reflector);
    const context = {
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => ({ user: { role: ROLES.CUSTOMER } }),
      }),
    } as unknown as ExecutionContext;

    expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
  });

  it('delegates HealthController check to Terminus HealthCheckService + PrismaHealthIndicator', async () => {
    const expected = { status: 'ok', details: { database: { status: 'up' } } };
    const pingCheck = vi.fn().mockResolvedValue({ database: { status: 'up' } });
    const check = vi.fn(async (indicators: Array<() => Promise<unknown>>) => {
      await Promise.all(indicators.map((fn) => fn()));
      return expected;
    });

    const controller = new HealthController(
      { check } as never,
      { pingCheck } as never,
      {} as never,
    );

    await expect(controller.check()).resolves.toEqual(expected);
    expect(pingCheck).toHaveBeenCalledTimes(1);
  });

  it('validates active users and rejects blocked users in Passport JwtStrategy', async () => {
    const configService = { getOrThrow: () => 'test-secret' } as never;
    const findUnique = vi
      .fn()
      .mockResolvedValueOnce({
        id: 'u1',
        email: 'user@allgo.local',
        name: 'User',
        phone: null,
        role: ROLES.CUSTOMER,
        isBlocked: false,
        createdAt: new Date('2026-12-02T00:00:00.000Z'),
      })
      .mockResolvedValueOnce({
        id: 'u2',
        email: 'blocked@allgo.local',
        name: 'Blocked',
        phone: null,
        role: ROLES.CUSTOMER,
        isBlocked: true,
        createdAt: new Date('2026-12-02T00:00:00.000Z'),
      });

    const strategy = new JwtStrategy(configService, { user: { findUnique } } as never);
    const activeUser = await strategy.validate({
      sub: 'u1',
      email: 'user@allgo.local',
      role: ROLES.CUSTOMER,
    });
    expect(activeUser.id).toBe('u1');

    await expect(
      strategy.validate({ sub: 'u2', email: 'blocked@allgo.local', role: ROLES.CUSTOMER }),
    ).rejects.toThrow();

    const guard = new JwtAuthGuard({
      getAllAndOverride: vi.fn().mockReturnValue(true),
    } as never);
    expect(guard.canActivate({ getHandler: () => ({}), getClass: () => ({}) } as never)).toBe(true);
  });
});
