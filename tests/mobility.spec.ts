import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { DELIVERY_JOB_STATUSES, RIDE_STATUSES } from '@org/constants';
import {
  calculateTrackedDistanceKm,
  canTransitionDeliveryJob,
  canTransitionRideStatus,
} from '@org/domain';
import type { AuthenticatedIdentity } from '@org/types';
import {
  completeRideTripSchema,
  deliveryProofSchema,
  requestPayoutSchema,
  startRideTripSchema,
  uploadPartnerDocumentSchema,
} from '@org/validation';
import { describe, expect, it, vi } from 'vitest';
import { PartnersController } from '../apps/api/src/partners/partners.controller';
import { RidesController } from '../apps/api/src/rides/rides.controller';

const mockDb = vi.hoisted(() => ({
  select: vi.fn(),
  insert: vi.fn(),
  update: vi.fn(),
  transaction: vi.fn(),
}));

vi.mock('@org/database', async () => {
  const actual = await vi.importActual<typeof import('@org/database')>('@org/database');
  return {
    ...actual,
    getDb: () => mockDb,
  };
});

function makePartnerIdentity(overrides: Partial<AuthenticatedIdentity> = {}): AuthenticatedIdentity {
  return {
    userId: 'user-partner-1',
    email: 'partner@allgo.test',
    name: 'Partner One',
    role: 'partner',
    platformPermissions: [],
    appAccess: [],
    customerProfile: null,
    merchantMemberships: [],
    mobilityPartner: {
      id: 'partner-1',
      verificationStatus: 'approved',
      status: 'active',
      capabilities: ['delivery', 'ride'],
    },
    ...overrides,
  };
}

function makeCustomerIdentity(overrides: Partial<AuthenticatedIdentity> = {}): AuthenticatedIdentity {
  return {
    userId: 'user-customer-1',
    email: 'customer@allgo.test',
    name: 'Customer One',
    role: 'customer',
    platformPermissions: [],
    appAccess: [],
    customerProfile: {
      id: 'customer-1',
      defaultCity: 'Bengaluru',
    },
    merchantMemberships: [],
    mobilityPartner: null,
    ...overrides,
  };
}

function mockSelectChain(result: unknown[]) {
  const chain = {
    from: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    orderBy: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    offset: vi.fn().mockResolvedValue(result),
    then: (resolve: (value: unknown[]) => unknown) => Promise.resolve(resolve(result)),
  };
  mockDb.select.mockReturnValueOnce(chain);
}

describe('Domain helpers & validation schemas', () => {
  it('calculates tracked distance across GPS points', () => {
    expect(calculateTrackedDistanceKm([])).toBe(0);
    expect(calculateTrackedDistanceKm([{ latitude: 12.97, longitude: 77.59 }])).toBe(0);
    const dist = calculateTrackedDistanceKm([
      { latitude: 12.9716, longitude: 77.5946 },
      { latitude: 12.9816, longitude: 77.5946 },
    ]);
    expect(dist).toBeGreaterThan(1);
    expect(dist).toBeLessThan(1.2);
  });

  it('validates delivery and ride state transitions', () => {
    expect(
      canTransitionDeliveryJob(
        DELIVERY_JOB_STATUSES.PICKED_UP,
        DELIVERY_JOB_STATUSES.DELIVERED,
      ),
    ).toBe(true);
    expect(
      canTransitionDeliveryJob(
        DELIVERY_JOB_STATUSES.ACCEPTED,
        DELIVERY_JOB_STATUSES.DELIVERED,
      ),
    ).toBe(false);
    expect(
      canTransitionRideStatus(RIDE_STATUSES.IN_PROGRESS, RIDE_STATUSES.COMPLETED),
    ).toBe(true);
    expect(
      canTransitionRideStatus(RIDE_STATUSES.COMPLETED, RIDE_STATUSES.IN_PROGRESS),
    ).toBe(false);
  });

  it('validates mobility Zod schemas', () => {
    expect(
      uploadPartnerDocumentSchema.safeParse({
        documentType: 'driving_license',
        documentNumber: 'DL-1234',
        documentUrl: 'https://cdn.allgo.test/dl.png',
      }).success,
    ).toBe(true);
    expect(requestPayoutSchema.safeParse({ amount: 250 }).success).toBe(true);
    expect(requestPayoutSchema.safeParse({ amount: -10 }).success).toBe(false);
    expect(deliveryProofSchema.safeParse({ otpVerified: '1234' }).success).toBe(true);
    expect(startRideTripSchema.safeParse({ startPin: '4321' }).success).toBe(true);
    expect(startRideTripSchema.safeParse({ startPin: '12' }).success).toBe(false);
    expect(completeRideTripSchema.safeParse({ actualDistanceKm: 4.5 }).success).toBe(true);
  });
});

describe('PartnersController', () => {
  it('rejects completing a delivery job from an invalid state', async () => {
    const controller = new PartnersController();
    mockSelectChain([
      {
        id: 'job-1',
        orderId: 'order-1',
        partnerId: 'partner-1',
        status: DELIVERY_JOB_STATUSES.ACCEPTED,
        payoutAmount: '50.00',
        currency: 'INR',
      },
    ]);

    await expect(
      controller.completeDeliveryJob(makePartnerIdentity(), 'job-1', {}),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('requires approved partner for payout requests', async () => {
    const controller = new PartnersController();
    const unapproved = makePartnerIdentity({
      mobilityPartner: {
        id: 'partner-1',
        verificationStatus: 'pending',
        status: 'active',
        capabilities: ['delivery'],
      },
    });

    await expect(
      controller.requestPayout(unapproved, { amount: 100 }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('RidesController', () => {
  it('rejects startTrip with wrong startPin', async () => {
    const controller = new RidesController();
    mockSelectChain([
      {
        id: 'trip-1',
        partnerId: 'partner-1',
        customerId: 'customer-1',
        status: RIDE_STATUSES.PARTNER_ASSIGNED,
        startPin: '9999',
      },
    ]);

    await expect(
      controller.startTrip(makePartnerIdentity(), 'trip-1', { startPin: '1234' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects completeTrip when trip is not in_progress', async () => {
    const controller = new RidesController();
    mockSelectChain([
      {
        id: 'trip-1',
        partnerId: 'partner-1',
        customerId: 'customer-1',
        status: RIDE_STATUSES.PARTNER_ASSIGNED,
      },
    ]);

    await expect(
      controller.completeTrip(makePartnerIdentity(), 'trip-1', {}),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('enforces trip participation on reportSafetyEvent and getTrip', async () => {
    const controller = new RidesController();
    const outsider = makeCustomerIdentity({
      userId: 'user-outsider',
      customerProfile: { id: 'customer-other', defaultCity: 'Bengaluru' },
    });

    mockSelectChain([
      {
        id: 'trip-1',
        rideRequestId: 'req-1',
        customerId: 'customer-1',
        partnerId: 'partner-1',
        categoryId: 'cat-1',
        status: RIDE_STATUSES.IN_PROGRESS,
        finalFare: null,
        currency: 'INR',
        createdAt: new Date(),
      },
    ]);

    await expect(
      controller.reportSafetyEvent(outsider, 'trip-1', { eventType: 'sos' }),
    ).rejects.toBeInstanceOf(ForbiddenException);

    mockSelectChain([]);
    await expect(controller.getTrip(outsider, 'missing-trip')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
