import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  APP_IDS,
  MERCHANT_BUSINESS_TYPES,
  MERCHANT_ROLES,
  ORDER_STATUSES,
  PLATFORM_ROLES,
  RIDE_STATUSES,
} from '@org/constants';
import {
  assertOrderTransition,
  calculateRideFare,
  canTransitionOrderStatus,
  canTransitionRideStatus,
  isPartnerEligibleForDelivery,
  isPartnerEligibleForRide,
  rankPartnerCandidates,
} from '@org/domain';
import {
  buildCorsConfig,
  getBetterAuthTrustedOrigins,
  getCorsOrigins,
  getPublicEnv,
  getServerEnv,
} from '@org/env';
import {
  UnsupportedPaymentProviderError,
  calculateCommissionBreakdown,
  createMockOrProviderPaymentIntent,
  verifyWebhookSignature,
} from '@org/payments';
import {
  AuthorizationError,
  assertCustomerOwnership,
  assertMerchantAccess,
  assertPartnerOwnership,
  assertPlatformPermission,
} from '@org/permissions';
import type { AuthenticatedIdentity } from '@org/types';
import {
  generatePlaceholderEmail,
  haversineDistanceKm,
  isPlaceholderEmail,
  normalizePhoneNumber,
} from '@org/utils';
import { BadRequestException, type ArgumentsHost, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { GlobalExceptionFilter } from '../apps/api/src/common/http-exception.filter';
import {
  AppAccessGuard,
  PlatformPermissionGuard,
  PlatformRoleGuard,
} from '../apps/api/src/common/auth.guard';
import {
  createOrderSchema,
  merchantOnboardingSchema,
  rideRequestSchema,
  sendOtpSchema,
} from '@org/validation';

function makeIdentity(overrides: Partial<AuthenticatedIdentity> = {}): AuthenticatedIdentity {
  return {
    userId: 'user-1',
    sessionId: 'sess-1',
    name: 'Test User',
    email: 'test@allgo.local',
    isPlaceholderEmail: false,
    phoneNumber: 'Phone Number',
    phoneNumberVerified: true,
    role: 'customer',
    banned: false,
    appAccess: [],
    platformStaff: null,
    customerProfile: null,
    merchantMemberships: [],
    mobilityPartner: null,
    ...overrides,
  };
}

describe('RBAC & Resource-Level Authorization', () => {
  it('denies finance permissions to support_manager', () => {
    const support = makeIdentity({
      platformStaff: {
        id: 'staff-1',
        role: PLATFORM_ROLES.SUPPORT_MANAGER,
        department: 'Support',
        status: 'active',
      },
    });
    expect(() => assertPlatformPermission(support, 'users:sessions:revoke')).not.toThrow();
    expect(() => assertPlatformPermission(support, 'finance:manage')).toThrow(AuthorizationError);
  });

  it('scopes store_manager to assigned store and blocks cross-merchant access', () => {
    const manager = makeIdentity({
      merchantMemberships: [
        {
          id: 'mem-1',
          merchantAccountId: 'merchant-a',
          merchantName: 'Alpha Foods',
          businessType: MERCHANT_BUSINESS_TYPES.MULTI_BRANCH,
          role: MERCHANT_ROLES.STORE_MANAGER,
          brandId: 'brand-a',
          storeId: 'store-1',
          status: 'active',
          verificationStatus: 'approved',
        },
      ],
    });

    expect(() =>
      assertMerchantAccess(manager, 'merchant-a', 'orders:fulfill', {
        storeId: 'store-1',
      }),
    ).not.toThrow();

    expect(() =>
      assertMerchantAccess(manager, 'merchant-a', 'orders:fulfill', {
        storeId: 'store-2',
      }),
    ).toThrow(AuthorizationError);

    expect(() => assertMerchantAccess(manager, 'merchant-b', 'orders:read')).toThrow(
      AuthorizationError,
    );
  });

  it('blocks operational permissions for unapproved merchants while allowing merchant:read', () => {
    const pendingMerchant = makeIdentity({
      merchantMemberships: [
        {
          id: 'mem-pending',
          merchantAccountId: 'merchant-pending',
          merchantName: 'Pending Kitchen',
          businessType: MERCHANT_BUSINESS_TYPES.HOME_KITCHEN,
          role: MERCHANT_ROLES.BUSINESS_OWNER,
          brandId: null,
          storeId: null,
          status: 'active',
          verificationStatus: 'pending',
        },
      ],
    });

    expect(() =>
      assertMerchantAccess(pendingMerchant, 'merchant-pending', 'merchant:read'),
    ).not.toThrow();
    expect(() =>
      assertMerchantAccess(pendingMerchant, 'merchant-pending', 'catalog:manage'),
    ).toThrow(AuthorizationError);
    expect(() =>
      assertMerchantAccess(pendingMerchant, 'merchant-pending', 'orders:fulfill'),
    ).toThrow(AuthorizationError);
  });

  it('enforces customer and partner ownership', () => {
    const customer = makeIdentity({
      customerProfile: {
        id: 'cust-1',
        displayName: 'Asha',
        contactEmail: null,
        defaultLatitude: null,
        defaultLongitude: null,
        status: 'active',
      },
    });
    expect(() => assertCustomerOwnership(customer, 'cust-1')).not.toThrow();
    expect(() => assertCustomerOwnership(customer, 'cust-2')).toThrow(AuthorizationError);

    const partner = makeIdentity({
      mobilityPartner: {
        id: 'part-1',
        fullName: 'Ravi',
        verificationStatus: 'approved',
        capabilities: ['delivery'],
        isOnline: true,
        activeCapability: 'delivery',
      },
    });
    expect(() => assertPartnerOwnership(partner, 'part-1')).not.toThrow();
    expect(() => assertPartnerOwnership(partner, 'part-2')).toThrow(AuthorizationError);
  });
});

describe('Domain State Machines, Ride Fares & Partner Dispatch', () => {
  it('validates order and ride transitions', () => {
    expect(
      canTransitionOrderStatus(ORDER_STATUSES.CONFIRMED, ORDER_STATUSES.MERCHANT_ACCEPTED),
    ).toBe(true);
    expect(() =>
      assertOrderTransition(ORDER_STATUSES.DELIVERED, ORDER_STATUSES.PREPARING),
    ).toThrow();
    expect(canTransitionRideStatus(RIDE_STATUSES.IN_PROGRESS, RIDE_STATUSES.COMPLETED)).toBe(true);
    expect(canTransitionRideStatus(RIDE_STATUSES.COMPLETED, RIDE_STATUSES.IN_PROGRESS)).toBe(false);
  });

  it('calculates ride fare with minimum fare, commission, and partner earnings', () => {
    const shortRide = calculateRideFare(
      {
        categoryId: 'cat-bike',
        categoryName: 'Bike Taxi',
        vehicleType: 'motorcycle',
        baseFare: 15,
        perKmRate: 6,
        perMinuteRate: 1,
        minimumFare: 25,
        platformCommissionPercent: 20,
      },
      0.5,
      2,
    );
    expect(shortRide.totalFare).toBe(25);
    expect(shortRide.platformCommission).toBe(5);
    expect(shortRide.partnerEarnings).toBe(20);

    const longerRide = calculateRideFare(
      {
        categoryId: 'cat-cab',
        categoryName: 'Mini Cab',
        vehicleType: 'car',
        baseFare: 40,
        perKmRate: 14,
        perMinuteRate: 2,
        minimumFare: 60,
        platformCommissionPercent: 15,
      },
      10,
      20,
    );
    expect(longerRide.totalFare).toBe(220);
    expect(longerRide.platformCommission).toBe(33);
    expect(longerRide.partnerEarnings).toBe(187);
  });

  it('prevents incompatible concurrent jobs for mobility partners', () => {
    const pickup = { latitude: 12.9716, longitude: 77.5946 };
    const partnerOnRide = {
      partnerId: 'p1',
      isOnline: true,
      verificationStatus: 'approved',
      capabilities: ['delivery', 'ride'] as ('delivery' | 'ride')[],
      activeCapability: 'ride' as const,
      activeDeliveryJobsCount: 0,
      activeRidesCount: 1,
      maxConcurrentDeliveries: 2,
      location: { latitude: 12.972, longitude: 77.595 },
      serviceRadiusKm: 10,
      ratingAverage: 4.9,
    };

    expect(isPartnerEligibleForDelivery(partnerOnRide, pickup)).toBe(false);
    expect(isPartnerEligibleForRide(partnerOnRide, pickup)).toBe(false);

    const freePartner = { ...partnerOnRide, partnerId: 'p2', activeRidesCount: 0 };
    expect(isPartnerEligibleForDelivery(freePartner, pickup)).toBe(true);
    expect(isPartnerEligibleForRide(freePartner, pickup)).toBe(true);

    const ranked = rankPartnerCandidates([freePartner], pickup);
    expect(ranked[0]?.partnerId).toBe('p2');
  });
});

describe('Environment, CORS, Payments & Validation', () => {
  it('rejects short BETTER_AUTH_SECRET and wildcard CORS with credentials', () => {
    expect(() =>
      getServerEnv({
        DATABASE_URL: 'postgresql://localhost/test',
        BETTER_AUTH_SECRET: 'too-short',
        BETTER_AUTH_URL: 'http://localhost:3000/api/auth',
      }),
    ).toThrow();

    const validEnv = getServerEnv({
      DATABASE_URL: 'postgresql://localhost/test',
      BETTER_AUTH_SECRET: 'a-very-secure-32-character-secret-key-1234',
      BETTER_AUTH_URL: 'http://localhost:3000/api/auth',
      CORS_ORIGINS: '*',
    });
    expect(() => buildCorsConfig(validEnv)).toThrow(/Wildcard CORS/);

    const separatedEnv = getServerEnv({
      DATABASE_URL: 'postgresql://localhost/test',
      BETTER_AUTH_SECRET: 'a-very-secure-32-character-secret-key-1234',
      BETTER_AUTH_URL: 'http://localhost:3000/api/auth',
      CORS_ORIGINS: 'https://cors-only.example.com',
      BETTER_AUTH_TRUSTED_ORIGINS: 'https://auth-only.example.com',
    });
    expect(getCorsOrigins(separatedEnv)).toContain('https://cors-only.example.com');
    expect(getCorsOrigins(separatedEnv)).not.toContain('https://auth-only.example.com');
    expect(getBetterAuthTrustedOrigins(separatedEnv)).toContain('https://auth-only.example.com');
    expect(getBetterAuthTrustedOrigins(separatedEnv)).not.toContain(
      'https://cors-only.example.com',
    );

    const pub = getPublicEnv();
    expect(pub.NEXT_PUBLIC_API_URL).toBeTruthy();
    expect(pub.NEXT_PUBLIC_APP_NAME).toBeTruthy();
  });

  it('verifies HMAC webhook signatures and commission math', () => {
    const secret = 'whsec_test_secret_123';
    const payload = JSON.stringify({ event: 'payment.captured', amount: 500 });
    const sig = createHmac('sha256', secret).update(payload).digest('hex');

    expect(verifyWebhookSignature(payload, sig, secret)).toBe(true);
    expect(verifyWebhookSignature(payload, 'tampered', secret)).toBe(false);

    const comm = calculateCommissionBreakdown(1000, 12.5);
    expect(comm.platformCommission).toBe(125);
    expect(comm.netPayableAmount).toBe(875);
  });

  it('rejects mock payment provider in production while allowing it in development and test', () => {
    const baseEnv = {
      DATABASE_URL: 'postgresql://localhost/test',
      BETTER_AUTH_SECRET: 'a-very-secure-32-character-secret-key-1234',
      BETTER_AUTH_URL: 'http://localhost:3000/api/auth',
    };

    expect(() =>
      getServerEnv({
        ...baseEnv,
        NODE_ENV: 'production',
        PAYMENT_PROVIDER: 'mock',
      }),
    ).toThrow(/PAYMENT_PROVIDER=mock is forbidden/);

    expect(() =>
      getServerEnv({
        ...baseEnv,
        NODE_ENV: 'production',
      }),
    ).toThrow(/PAYMENT_PROVIDER=mock is forbidden/);

    expect(
      getServerEnv({
        ...baseEnv,
        NODE_ENV: 'production',
        PAYMENT_PROVIDER: 'stripe',
      }).PAYMENT_PROVIDER,
    ).toBe('stripe');

    expect(
      getServerEnv({
        ...baseEnv,
        NODE_ENV: 'development',
        PAYMENT_PROVIDER: 'mock',
      }).PAYMENT_PROVIDER,
    ).toBe('mock');

    expect(
      getServerEnv({
        ...baseEnv,
        NODE_ENV: 'test',
        PAYMENT_PROVIDER: 'mock',
      }).PAYMENT_PROVIDER,
    ).toBe('mock');
  });

  it('fails explicitly for unsupported stripe/razorpay providers without fabricating captures', async () => {
    const intentInput = {
      amount: 199.5,
      referenceId: 'ord_1234',
      idempotencyKey: 'idem_key_123456',
      customerUserId: 'user_1',
    };

    await expect(createMockOrProviderPaymentIntent('stripe', intentInput)).rejects.toThrow(
      UnsupportedPaymentProviderError,
    );
    await expect(createMockOrProviderPaymentIntent('razorpay', intentInput)).rejects.toThrow(
      UnsupportedPaymentProviderError,
    );

    const mockResult = await createMockOrProviderPaymentIntent('mock', intentInput);
    expect(mockResult.provider).toBe('mock');
    expect(mockResult.status).toBe('captured');

    const prevNodeEnv = process.env['NODE_ENV'];
    process.env['NODE_ENV'] = 'production';
    try {
      await expect(createMockOrProviderPaymentIntent('mock', intentInput)).rejects.toThrow(
        /production/,
      );
    } finally {
      process.env['NODE_ENV'] = prevNodeEnv;
    }
  });

  it('normalizes phone numbers, detects placeholder emails, and validates payloads', () => {
    expect(normalizePhoneNumber('9876543210')).toBe('9876543210');
    const placeholder = generatePlaceholderEmail('9876543210');
    expect(isPlaceholderEmail(placeholder)).toBe(true);
    expect(isPlaceholderEmail('alice@example.com')).toBe(false);

    expect(
      haversineDistanceKm(
        { latitude: 12.9716, longitude: 77.5946 },
        { latitude: 12.9716, longitude: 77.5946 },
      ),
    ).toBe(0);

    expect(
      sendOtpSchema.safeParse({
        phoneNumber: '9876543210',
        appId: APP_IDS.CUSTOMER,
      }).success,
    ).toBe(true);

    expect(
      merchantOnboardingSchema.safeParse({
        ownerName: 'Meera',
        businessName: 'Meera Home Kitchen',
        businessType: MERCHANT_BUSINESS_TYPES.HOME_KITCHEN,
        storeName: 'Meera Kitchen Indiranagar',
        addressLine1: '12th Main',
        city: 'Bengaluru',
        state: 'KA',
        postalCode: '560038',
        latitude: 12.9784,
        longitude: 77.6408,
      }).success,
    ).toBe(true);

    expect(
      createOrderSchema.safeParse({
        storeId: '11111111-1111-4111-8111-111111111111',
        addressId: '22222222-2222-4222-8222-222222222222',
        orderType: 'home_food',
        idempotencyKey: 'idem_key_123456',
      }).success,
    ).toBe(true);

    expect(
      rideRequestSchema.safeParse({
        categoryId: '33333333-3333-4333-8333-333333333333',
        pickupAddress: 'MG Road',
        pickupLatitude: 12.975,
        pickupLongitude: 77.606,
        dropoffAddress: 'Koramangala',
        dropoffLatitude: 12.935,
        dropoffLongitude: 77.624,
        idempotencyKey: 'ride_idem_123456',
      }).success,
    ).toBe(true);
  });
});

describe('NestJS Exception Filter & Guards', () => {
  function makeHost() {
    let statusCode = 0;
    let body: unknown = null;
    const res = {
      status(code: number) {
        statusCode = code;
        return this;
      },
      json(payload: unknown) {
        body = payload;
        return this;
      },
    };
    const req = { method: 'GET', url: '/api/test', originalUrl: '/api/test' };
    const host = {
      switchToHttp: () => ({
        getResponse: () => res,
        getRequest: () => req,
      }),
    } as unknown as ArgumentsHost;
    return { host, getResult: () => ({ statusCode, body }) };
  }

  it('formats AuthorizationError, validation HttpException, and hides internal errors in production', () => {
    const filter = new GlobalExceptionFilter();

    const authCase = makeHost();
    filter.catch(new AuthorizationError('No access'), authCase.host);
    expect(authCase.getResult()).toEqual({
      statusCode: 403,
      body: { success: false, error: { code: 'FORBIDDEN', message: 'No access' } },
    });

    const validationCase = makeHost();
    filter.catch(
      new BadRequestException({ message: ['email must be valid', 'name is required'] }),
      validationCase.host,
    );
    expect(validationCase.getResult()).toEqual({
      statusCode: 400,
      body: {
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Validation failed',
          details: ['email must be valid', 'name is required'],
        },
      },
    });

    const prevNodeEnv = process.env['NODE_ENV'];
    process.env['NODE_ENV'] = 'production';
    try {
      const internalCase = makeHost();
      filter.catch(new Error('pg password leaked'), internalCase.host);
      expect(internalCase.getResult()).toEqual({
        statusCode: 500,
        body: {
          success: false,
          error: { code: 'INTERNAL_ERROR', message: 'An unexpected error occurred' },
        },
      });
    } finally {
      process.env['NODE_ENV'] = prevNodeEnv;
    }
  });

  it('enforces PlatformRoleGuard, PlatformPermissionGuard, and AppAccessGuard', () => {
    const reflector = {
      getAllAndOverride: (key: string) => {
        if (key === 'platform_roles') return [PLATFORM_ROLES.ADMIN];
        if (key === 'platform_permission') return 'finance:manage';
        if (key === 'required_app_access') return APP_IDS.ADMIN;
        return undefined;
      },
    } as unknown as Reflector;

    const makeCtx = (identity?: AuthenticatedIdentity) =>
      ({
        getHandler: () => () => undefined,
        getClass: () => class {},
        switchToHttp: () => ({
          getRequest: () => ({ identity }),
        }),
      }) as unknown as ExecutionContext;

    const roleGuard = new PlatformRoleGuard(reflector);
    const permGuard = new PlatformPermissionGuard(reflector);
    const appGuard = new AppAccessGuard(reflector);

    const support = makeIdentity({
      platformStaff: {
        id: 's1',
        role: PLATFORM_ROLES.SUPPORT_MANAGER,
        department: 'Support',
        status: 'active',
      },
      appAccess: [{ appId: APP_IDS.CUSTOMER, status: 'active', onboardingCompleted: true }],
    });

    expect(() => roleGuard.canActivate(makeCtx(support))).toThrow(AuthorizationError);
    expect(() => permGuard.canActivate(makeCtx(support))).toThrow(AuthorizationError);
    expect(() => appGuard.canActivate(makeCtx(support))).toThrow(AuthorizationError);

    const superAdmin = makeIdentity({
      platformStaff: {
        id: 's2',
        role: PLATFORM_ROLES.SUPER_ADMIN,
        department: 'Exec',
        status: 'active',
      },
      appAccess: [{ appId: APP_IDS.ADMIN, status: 'active', onboardingCompleted: true }],
    });
    const adminUser = makeIdentity({
      platformStaff: {
        id: 's3',
        role: PLATFORM_ROLES.ADMIN,
        department: 'Ops',
        status: 'active',
      },
      appAccess: [{ appId: APP_IDS.ADMIN, status: 'active', onboardingCompleted: true }],
    });

    expect(roleGuard.canActivate(makeCtx(adminUser))).toBe(true);
    expect(appGuard.canActivate(makeCtx(adminUser))).toBe(true);
    expect(permGuard.canActivate(makeCtx(superAdmin))).toBe(true);
  });
});
