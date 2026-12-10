import { ApiBearerAuth, ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { DELIVERY_JOB_STATUSES, PARTNER_CAPABILITIES, RIDE_STATUSES, type RideStatus } from '@org/constants';
import {
  and,
  asc,
  deliveryJobs,
  desc,
  eq,
  getDb,
  inAppNotifications,
  mobilityPartnerProfiles,
  orderBundles,
  orders,
  partnerAvailability,
  partnerEarnings,
  partnerLocationUpdates,
  rideAssignments,
  rideCancellations,
  rideCategories,
  rideFares,
  ridePayments,
  rideQuotes,
  rideRequests,
  rideSafetyEvents,
  rideStatusHistory,
  rideTrips,
} from '@org/database';
import {
  calculateRideFare,
  calculateTrackedDistanceKm,
  canTransitionRideStatus,
  isRideHandoffWindowActive,
} from '@org/domain';
import { calculateRoadAdjustedDistanceKm, estimateTravelMinutes } from '@org/location';
import { assertCustomerOwnership, assertPartnerOwnership } from '@org/permissions';
import type {
  AuthenticatedIdentity,
  RideQuoteSummary,
  RideTripSummary,
} from '@org/types';
import { toMoneyString } from '@org/utils';
import {
  completeRideTripSchema,
  rideEstimateSchema,
  rideHandoffRequestSchema,
  rideHandoffRespondSchema,
  rideRequestSchema,
  startRideTripSchema,
} from '@org/validation';
import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { AuthGuard, CurrentIdentity } from '../common/auth.guard';
import { ZodValidationPipe } from '../common/zod-validation.pipe';

const safetyEventSchema = z.object({
  eventType: z.enum(['sos', 'route_deviation', 'support_alert']),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  notes: z.string().max(500).optional(),
});

const cancelRideSchema = z.object({
  reason: z.string().min(2).max(300),
});

@ApiTags('Rides')
@Controller('rides')
export class RidesController {
  @Get('categories')
  async listCategories() {
    const db = getDb();
    return db.select().from(rideCategories).where(eq(rideCategories.isActive, true));
  }

  @Post('estimate')
  async estimateFares(
    @Body(new ZodValidationPipe(rideEstimateSchema))
    body: z.infer<typeof rideEstimateSchema>,
  ) {
    const db = getDb();
    const categories = await db
      .select()
      .from(rideCategories)
      .where(eq(rideCategories.isActive, true));

    const distanceKm = calculateRoadAdjustedDistanceKm(
      { latitude: body.pickupLatitude, longitude: body.pickupLongitude },
      { latitude: body.dropoffLatitude, longitude: body.dropoffLongitude },
    );
    const durationMin = estimateTravelMinutes(distanceKm, 28);

    return categories.map((cat) =>
      calculateRideFare(
        {
          categoryId: cat.id,
          categoryName: cat.name,
          vehicleType: cat.vehicleType,
          baseFare: Number.parseFloat(cat.baseFare),
          perKmRate: Number.parseFloat(cat.perKmRate),
          perMinuteRate: Number.parseFloat(cat.perMinuteRate),
          minimumFare: Number.parseFloat(cat.minimumFare),
          platformCommissionPercent: Number.parseFloat(cat.platformCommissionPercent),
          waitingChargePerMinute: Number.parseFloat(cat.waitingChargePerMinute),
          currency: cat.currency,
        },
        distanceKm,
        durationMin,
      ),
    );
  }

  @Post('quotes')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiCookieAuth('allgo.session_token')
  async createQuotes(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Body(new ZodValidationPipe(rideEstimateSchema))
    body: z.infer<typeof rideEstimateSchema>,
  ): Promise<RideQuoteSummary[]> {
    const db = getDb();
    const categories = await db
      .select()
      .from(rideCategories)
      .where(eq(rideCategories.isActive, true));

    const distanceKm = calculateRoadAdjustedDistanceKm(
      { latitude: body.pickupLatitude, longitude: body.pickupLongitude },
      { latitude: body.dropoffLatitude, longitude: body.dropoffLongitude },
    );
    const durationMin = estimateTravelMinutes(distanceKm, 28);
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

    const quotes: RideQuoteSummary[] = [];
    for (const cat of categories) {
      const fare = calculateRideFare(
        {
          categoryId: cat.id,
          categoryName: cat.name,
          vehicleType: cat.vehicleType,
          baseFare: Number.parseFloat(cat.baseFare),
          perKmRate: Number.parseFloat(cat.perKmRate),
          perMinuteRate: Number.parseFloat(cat.perMinuteRate),
          minimumFare: Number.parseFloat(cat.minimumFare),
          platformCommissionPercent: Number.parseFloat(cat.platformCommissionPercent),
          waitingChargePerMinute: Number.parseFloat(cat.waitingChargePerMinute),
          currency: cat.currency,
        },
        distanceKm,
        durationMin,
      );

      const [inserted] = await db
        .insert(rideQuotes)
        .values({
          customerId: identity.customerProfile?.id ?? null,
          categoryId: cat.id,
          distanceKm,
          estimatedDurationMin: durationMin,
          totalFare: toMoneyString(fare.totalFare),
          expiresAt,
        })
        .returning();

      quotes.push({
        id: inserted.id,
        categoryId: cat.id,
        categoryName: cat.name,
        vehicleType: cat.vehicleType,
        distanceKm,
        estimatedDurationMin: durationMin,
        totalFare: inserted.totalFare,
        currency: fare.currency,
        expiresAt: inserted.expiresAt.toISOString(),
      });
    }

    return quotes;
  }

  @Post('request')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiCookieAuth('allgo.session_token')
  async requestRide(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Body(new ZodValidationPipe(rideRequestSchema))
    body: z.infer<typeof rideRequestSchema>,
  ) {
    if (!identity.customerProfile) {
      throw new BadRequestException('Complete customer onboarding first');
    }
    const customerId = identity.customerProfile.id;
    const db = getDb();

    const [existing] = await db
      .select()
      .from(rideRequests)
      .where(eq(rideRequests.idempotencyKey, body.idempotencyKey))
      .limit(1);

    if (existing) {
      assertCustomerOwnership(identity, existing.customerId);
      return existing;
    }

    const [category] = await db
      .select()
      .from(rideCategories)
      .where(and(eq(rideCategories.id, body.categoryId), eq(rideCategories.isActive, true)))
      .limit(1);

    if (!category) {
      throw new NotFoundException('Ride category not found');
    }

    const distanceKm = calculateRoadAdjustedDistanceKm(
      { latitude: body.pickupLatitude, longitude: body.pickupLongitude },
      { latitude: body.dropoffLatitude, longitude: body.dropoffLongitude },
    );
    const durationMin = estimateTravelMinutes(distanceKm, 28);
    const fare = calculateRideFare(
      {
        categoryId: category.id,
        categoryName: category.name,
        vehicleType: category.vehicleType,
        baseFare: Number.parseFloat(category.baseFare),
        perKmRate: Number.parseFloat(category.perKmRate),
        perMinuteRate: Number.parseFloat(category.perMinuteRate),
        minimumFare: Number.parseFloat(category.minimumFare),
        platformCommissionPercent: Number.parseFloat(category.platformCommissionPercent),
      },
      distanceKm,
      durationMin,
    );

    const [request] = await db
      .insert(rideRequests)
      .values({
        idempotencyKey: body.idempotencyKey,
        customerId,
        categoryId: category.id,
        pickupAddress: body.pickupAddress,
        pickupLatitude: body.pickupLatitude,
        pickupLongitude: body.pickupLongitude,
        dropoffAddress: body.dropoffAddress,
        dropoffLatitude: body.dropoffLatitude,
        dropoffLongitude: body.dropoffLongitude,
        estimatedDistanceKm: distanceKm,
        estimatedDurationMin: durationMin,
        estimatedFare: toMoneyString(fare.totalFare),
        paymentMethod: body.paymentMethod,
        status: RIDE_STATUSES.SEARCHING_PARTNER,
      })
      .returning();

    return { request, fareEstimate: fare };
  }

  @Post('handoff')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiCookieAuth('allgo.session_token')
  async requestRideHandoff(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Body(new ZodValidationPipe(rideHandoffRequestSchema))
    body: z.infer<typeof rideHandoffRequestSchema>,
  ) {
    if (!identity.customerProfile) {
      throw new BadRequestException('Complete customer onboarding first');
    }
    const customerId = identity.customerProfile.id;
    const db = getDb();

    const [existing] = await db
      .select()
      .from(rideRequests)
      .where(eq(rideRequests.idempotencyKey, body.idempotencyKey))
      .limit(1);

    if (existing) {
      assertCustomerOwnership(identity, existing.customerId);
      return existing;
    }

    const [job] = await db
      .select()
      .from(deliveryJobs)
      .where(eq(deliveryJobs.id, body.deliveryJobId))
      .limit(1);

    if (!job || job.status !== DELIVERY_JOB_STATUSES.DELIVERED) {
      throw new BadRequestException('Delivery must be completed before requesting a ride handoff');
    }

    if (job.orderId) {
      const [ord] = await db.select().from(orders).where(eq(orders.id, job.orderId)).limit(1);
      if (!ord) throw new NotFoundException('Order not found');
      assertCustomerOwnership(identity, ord.customerId);
    } else if (job.bundleId) {
      const [bnd] = await db
        .select()
        .from(orderBundles)
        .where(eq(orderBundles.id, job.bundleId))
        .limit(1);
      if (!bnd) throw new NotFoundException('Order bundle not found');
      assertCustomerOwnership(identity, bnd.customerId);
    }

    const now = new Date();
    if (!job.rideHandoffEligible || !job.partnerId || !isRideHandoffWindowActive(job.rideHandoffExpiresAt, now)) {
      throw new BadRequestException('The 3-minute post-delivery ride handoff window has expired');
    }

    const [category] = await db
      .select()
      .from(rideCategories)
      .where(and(eq(rideCategories.id, body.categoryId), eq(rideCategories.isActive, true)))
      .limit(1);

    if (!category) {
      throw new NotFoundException('Ride category not found');
    }

    const distanceKm = calculateRoadAdjustedDistanceKm(
      { latitude: job.dropoffLatitude, longitude: job.dropoffLongitude },
      { latitude: body.dropoffLatitude, longitude: body.dropoffLongitude },
    );
    const durationMin = estimateTravelMinutes(distanceKm, 28);
    const fare = calculateRideFare(
      {
        categoryId: category.id,
        categoryName: category.name,
        vehicleType: category.vehicleType,
        baseFare: Number.parseFloat(category.baseFare),
        perKmRate: Number.parseFloat(category.perKmRate),
        perMinuteRate: Number.parseFloat(category.perMinuteRate),
        minimumFare: Number.parseFloat(category.minimumFare),
        platformCommissionPercent: Number.parseFloat(category.platformCommissionPercent),
      },
      distanceKm,
      durationMin,
    );

    const [partner] = await db
      .select()
      .from(mobilityPartnerProfiles)
      .where(eq(mobilityPartnerProfiles.id, job.partnerId))
      .limit(1);

    const [request] = await db
      .insert(rideRequests)
      .values({
        idempotencyKey: body.idempotencyKey,
        customerId,
        categoryId: category.id,
        sourceDeliveryJobId: job.id,
        preferredPartnerId: job.partnerId,
        handoffExpiresAt: job.rideHandoffExpiresAt,
        pickupAddress: 'Delivery dropoff location',
        pickupLatitude: job.dropoffLatitude,
        pickupLongitude: job.dropoffLongitude,
        dropoffAddress: body.dropoffAddress,
        dropoffLatitude: body.dropoffLatitude,
        dropoffLongitude: body.dropoffLongitude,
        estimatedDistanceKm: distanceKm,
        estimatedDurationMin: durationMin,
        estimatedFare: toMoneyString(fare.totalFare),
        paymentMethod: body.paymentMethod,
        status: RIDE_STATUSES.HANDOFF_OFFERED,
      })
      .returning();

    if (partner) {
      await db.insert(inAppNotifications).values({
        userId: partner.userId,
        appId: 'driver',
        title: 'Ride continuation offer',
        body: `Customer wants a ride to ${body.dropoffAddress}. Accept within 3 minutes.`,
        eventType: 'ride.handoff.offered',
      });
    }

    return { request, fareEstimate: fare };
  }

  @Post(':requestId/handoff-respond')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiCookieAuth('allgo.session_token')
  async respondToRideHandoff(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param('requestId') requestId: string,
    @Body(new ZodValidationPipe(rideHandoffRespondSchema))
    body: z.infer<typeof rideHandoffRespondSchema>,
  ) {
    if (!identity.mobilityPartner) {
      throw new BadRequestException('Partner profile required');
    }
    const partnerId = identity.mobilityPartner.id;
    const db = getDb();

    const [reqRow] = await db
      .select()
      .from(rideRequests)
      .where(eq(rideRequests.id, requestId))
      .limit(1);

    if (!reqRow) {
      throw new NotFoundException('Ride request not found');
    }
    if (reqRow.preferredPartnerId !== partnerId) {
      throw new ForbiddenException('This ride handoff offer belongs to another partner');
    }
    if (reqRow.status !== RIDE_STATUSES.HANDOFF_OFFERED) {
      throw new BadRequestException('Ride handoff offer is no longer pending');
    }

    const now = new Date();
    const withinWindow = isRideHandoffWindowActive(reqRow.handoffExpiresAt, now);

    if (!body.accept || !withinWindow) {
      const [fallbackReq] = await db
        .update(rideRequests)
        .set({ status: RIDE_STATUSES.SEARCHING_PARTNER })
        .where(eq(rideRequests.id, reqRow.id))
        .returning();

      await db.insert(rideAssignments).values({
        rideRequestId: reqRow.id,
        partnerId,
        status: withinWindow ? 'declined' : 'expired',
        respondedAt: now,
      });

      return { accepted: false, fallbackToPool: true, request: fallbackReq };
    }

    return db.transaction(async (tx) => {
      const [updatedReq] = await tx
        .update(rideRequests)
        .set({ status: RIDE_STATUSES.PARTNER_ASSIGNED })
        .where(
          and(
            eq(rideRequests.id, reqRow.id),
            eq(rideRequests.status, RIDE_STATUSES.HANDOFF_OFFERED),
          ),
        )
        .returning();

      if (!updatedReq) {
        throw new BadRequestException('Ride handoff offer is no longer available');
      }

      await tx.insert(rideAssignments).values({
        rideRequestId: reqRow.id,
        partnerId,
        status: 'accepted',
        respondedAt: now,
      });

      const startPin = String(Math.floor(1000 + Math.random() * 9000));
      const [trip] = await tx
        .insert(rideTrips)
        .values({
          rideRequestId: reqRow.id,
          customerId: reqRow.customerId,
          partnerId,
          categoryId: reqRow.categoryId,
          status: RIDE_STATUSES.PARTNER_ARRIVED,
          startPin,
          shareToken: randomBytes(16).toString('hex'),
        })
        .returning();

      await tx
        .update(partnerAvailability)
        .set({ activeCapability: PARTNER_CAPABILITIES.RIDE })
        .where(eq(partnerAvailability.partnerId, partnerId));

      await tx.insert(rideStatusHistory).values({
        rideTripId: trip.id,
        fromStatus: RIDE_STATUSES.HANDOFF_OFFERED,
        toStatus: RIDE_STATUSES.PARTNER_ARRIVED,
        changedByUserId: identity.userId,
      });

      return { accepted: true, trip };
    });
  }

  @Get('available')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiCookieAuth('allgo.session_token')
  async listAvailableRideRequests(@CurrentIdentity() identity: AuthenticatedIdentity) {
    if (!identity.mobilityPartner) {
      return [];
    }
    const db = getDb();
    return db
      .select()
      .from(rideRequests)
      .where(eq(rideRequests.status, RIDE_STATUSES.SEARCHING_PARTNER))
      .orderBy(desc(rideRequests.createdAt))
      .limit(20);
  }

  @Post(':requestId/accept')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiCookieAuth('allgo.session_token')
  async acceptRideRequest(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param('requestId') requestId: string,
  ) {
    if (!identity.mobilityPartner) {
      throw new BadRequestException('Partner profile required');
    }
    if (identity.mobilityPartner.verificationStatus !== 'approved') {
      throw new BadRequestException('Partner account must be approved by admin');
    }
    const partnerId = identity.mobilityPartner.id;
    const db = getDb();

    return db.transaction(async (tx) => {
      const [reqRow] = await tx
        .update(rideRequests)
        .set({ status: RIDE_STATUSES.PARTNER_ASSIGNED })
        .where(
          and(
            eq(rideRequests.id, requestId),
            eq(rideRequests.status, RIDE_STATUSES.SEARCHING_PARTNER),
          ),
        )
        .returning();

      if (!reqRow) {
        throw new BadRequestException('Ride request is no longer available');
      }

      await tx.insert(rideAssignments).values({
        rideRequestId: reqRow.id,
        partnerId,
        status: 'accepted',
        respondedAt: new Date(),
      });

      const startPin = String(Math.floor(1000 + Math.random() * 9000));
      const [trip] = await tx
        .insert(rideTrips)
        .values({
          rideRequestId: reqRow.id,
          customerId: reqRow.customerId,
          partnerId,
          categoryId: reqRow.categoryId,
          status: RIDE_STATUSES.PARTNER_ASSIGNED,
          startPin,
          shareToken: randomBytes(16).toString('hex'),
        })
        .returning();

      await tx.insert(rideStatusHistory).values({
        rideTripId: trip.id,
        fromStatus: RIDE_STATUSES.SEARCHING_PARTNER,
        toStatus: RIDE_STATUSES.PARTNER_ASSIGNED,
        changedByUserId: identity.userId,
      });

      return trip;
    });
  }

  @Post('trips/:tripId/start')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiCookieAuth('allgo.session_token')
  async startTrip(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param('tripId') tripId: string,
    @Body(new ZodValidationPipe(startRideTripSchema))
    body: z.infer<typeof startRideTripSchema>,
  ) {
    if (!identity.mobilityPartner) {
      throw new BadRequestException('Partner profile required');
    }
    const db = getDb();
    const [trip] = await db.select().from(rideTrips).where(eq(rideTrips.id, tripId)).limit(1);

    if (!trip || !trip.partnerId) {
      throw new NotFoundException('Trip not found');
    }
    assertPartnerOwnership(identity, trip.partnerId);

    const canStart =
      trip.status === RIDE_STATUSES.PARTNER_ASSIGNED ||
      trip.status === RIDE_STATUSES.PARTNER_ARRIVING ||
      canTransitionRideStatus(trip.status as RideStatus, RIDE_STATUSES.IN_PROGRESS);
    if (!canStart) {
      throw new BadRequestException('Trip cannot be started from current status');
    }
    if (trip.startPin !== body.startPin) {
      throw new BadRequestException('Invalid start PIN');
    }

    const [updated] = await db
      .update(rideTrips)
      .set({
        status: RIDE_STATUSES.IN_PROGRESS,
        startedAt: new Date(),
      })
      .where(eq(rideTrips.id, trip.id))
      .returning();

    await db.insert(rideStatusHistory).values({
      rideTripId: trip.id,
      fromStatus: trip.status,
      toStatus: RIDE_STATUSES.IN_PROGRESS,
      changedByUserId: identity.userId,
    });

    return updated;
  }

  @Post('trips/:tripId/complete')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiCookieAuth('allgo.session_token')
  async completeTrip(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param('tripId') tripId: string,
    @Body(new ZodValidationPipe(completeRideTripSchema))
    body?: z.infer<typeof completeRideTripSchema>,
  ) {
    if (!identity.mobilityPartner) {
      throw new BadRequestException('Partner profile required');
    }
    const db = getDb();
    const [trip] = await db.select().from(rideTrips).where(eq(rideTrips.id, tripId)).limit(1);

    if (!trip || !trip.partnerId) {
      throw new NotFoundException('Trip not found');
    }
    assertPartnerOwnership(identity, trip.partnerId);

    if (!canTransitionRideStatus(trip.status as RideStatus, RIDE_STATUSES.COMPLETED)) {
      throw new BadRequestException('Trip must be in progress to complete');
    }

    const [reqRow] = await db
      .select()
      .from(rideRequests)
      .where(eq(rideRequests.id, trip.rideRequestId))
      .limit(1);

    const [category] = await db
      .select()
      .from(rideCategories)
      .where(eq(rideCategories.id, trip.categoryId))
      .limit(1);

    if (!reqRow || !category) {
      throw new NotFoundException('Ride metadata missing');
    }

    const locationPoints = await db
      .select({
        latitude: partnerLocationUpdates.latitude,
        longitude: partnerLocationUpdates.longitude,
      })
      .from(partnerLocationUpdates)
      .where(
        and(
          eq(partnerLocationUpdates.activeJobType, 'ride'),
          eq(partnerLocationUpdates.activeJobId, trip.id),
        ),
      )
      .orderBy(asc(partnerLocationUpdates.recordedAt));

    const trackedDistanceKm = calculateTrackedDistanceKm(locationPoints);
    const actualDistanceKm =
      trackedDistanceKm > 0
        ? trackedDistanceKm
        : (body?.actualDistanceKm ?? reqRow.estimatedDistanceKm);

    const actualDurationMin = trip.startedAt
      ? Math.max(1, Math.round((Date.now() - trip.startedAt.getTime()) / 60000))
      : (body?.actualDurationMin ?? reqRow.estimatedDurationMin);

    const fare = calculateRideFare(
      {
        categoryId: category.id,
        categoryName: category.name,
        vehicleType: category.vehicleType,
        baseFare: Number.parseFloat(category.baseFare),
        perKmRate: Number.parseFloat(category.perKmRate),
        perMinuteRate: Number.parseFloat(category.perMinuteRate),
        minimumFare: Number.parseFloat(category.minimumFare),
        platformCommissionPercent: Number.parseFloat(category.platformCommissionPercent),
        waitingChargePerMinute: Number.parseFloat(category.waitingChargePerMinute),
        currency: category.currency,
      },
      actualDistanceKm,
      actualDurationMin,
      body?.waitingMinutes ?? 0,
    );

    return db.transaction(async (tx) => {
      const [updated] = await tx
        .update(rideTrips)
        .set({
          status: RIDE_STATUSES.COMPLETED,
          completedAt: new Date(),
          actualDistanceKm,
          actualDurationMin,
          finalFare: toMoneyString(fare.totalFare),
        })
        .where(eq(rideTrips.id, trip.id))
        .returning();

      await tx
        .update(rideRequests)
        .set({ status: RIDE_STATUSES.COMPLETED })
        .where(eq(rideRequests.id, reqRow.id));

      await tx.insert(rideStatusHistory).values({
        rideTripId: trip.id,
        fromStatus: trip.status,
        toStatus: RIDE_STATUSES.COMPLETED,
        changedByUserId: identity.userId,
      });

      await tx.insert(rideFares).values({
        rideTripId: trip.id,
        baseFare: toMoneyString(fare.baseFare),
        distanceFare: toMoneyString(fare.distanceFare),
        timeFare: toMoneyString(fare.timeFare),
        platformCommission: toMoneyString(fare.platformCommission),
        partnerEarnings: toMoneyString(fare.partnerEarnings),
        totalFare: toMoneyString(fare.totalFare),
      });

      await tx.insert(ridePayments).values({
        rideTripId: trip.id,
        paymentMethod: reqRow.paymentMethod,
        amount: toMoneyString(fare.totalFare),
        status: 'captured',
      });

      await tx.insert(partnerEarnings).values({
        partnerId: trip.partnerId!,
        sourceType: 'ride',
        sourceId: trip.id,
        grossAmount: toMoneyString(fare.totalFare),
        platformCommission: toMoneyString(fare.platformCommission),
        netAmount: toMoneyString(fare.partnerEarnings),
      });

      return { trip: updated, fare };
    });
  }

  @Post(':requestId/cancel')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiCookieAuth('allgo.session_token')
  async cancelRide(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param('requestId') requestId: string,
    @Body(new ZodValidationPipe(cancelRideSchema))
    body: z.infer<typeof cancelRideSchema>,
  ) {
    const db = getDb();
    const [reqRow] = await db
      .select()
      .from(rideRequests)
      .where(eq(rideRequests.id, requestId))
      .limit(1);

    if (!reqRow) {
      throw new NotFoundException('Ride request not found');
    }
    assertCustomerOwnership(identity, reqRow.customerId);

    return db.transaction(async (tx) => {
      const [updated] = await tx
        .update(rideRequests)
        .set({ status: RIDE_STATUSES.CANCELLED_BY_CUSTOMER })
        .where(eq(rideRequests.id, reqRow.id))
        .returning();

      await tx.insert(rideCancellations).values({
        rideRequestId: reqRow.id,
        cancelledByRole: 'customer',
        reason: body.reason,
        cancellationFee: '0.00',
      });

      return updated;
    });
  }

  @Post('trips/:tripId/safety-event')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiCookieAuth('allgo.session_token')
  async reportSafetyEvent(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param('tripId') tripId: string,
    @Body(new ZodValidationPipe(safetyEventSchema))
    body: z.infer<typeof safetyEventSchema>,
  ) {
    const db = getDb();
    const [trip] = await db.select().from(rideTrips).where(eq(rideTrips.id, tripId)).limit(1);
    if (!trip) {
      throw new NotFoundException('Trip not found');
    }
    const isCustomer = identity.customerProfile?.id === trip.customerId;
    const isPartner = Boolean(trip.partnerId && identity.mobilityPartner?.id === trip.partnerId);
    if (!isCustomer && !isPartner) {
      throw new ForbiddenException('You are not a participant of this trip');
    }

    const [event] = await db
      .insert(rideSafetyEvents)
      .values({
        rideTripId: tripId,
        reportedByUserId: identity.userId,
        eventType: body.eventType,
        latitude: body.latitude ?? null,
        longitude: body.longitude ?? null,
        notes: body.notes ?? null,
      })
      .returning();
    return event;
  }

  @Get('trips/:tripId')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiCookieAuth('allgo.session_token')
  async getTrip(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param('tripId') tripId: string,
  ): Promise<RideTripSummary> {
    const db = getDb();
    const [trip] = await db.select().from(rideTrips).where(eq(rideTrips.id, tripId)).limit(1);
    if (!trip) {
      throw new NotFoundException('Trip not found');
    }
    const isCustomer = identity.customerProfile?.id === trip.customerId;
    const isPartner = Boolean(trip.partnerId && identity.mobilityPartner?.id === trip.partnerId);
    if (!isCustomer && !isPartner) {
      throw new ForbiddenException('You are not a participant of this trip');
    }

    const [reqRow] = await db
      .select()
      .from(rideRequests)
      .where(eq(rideRequests.id, trip.rideRequestId))
      .limit(1);

    return {
      id: trip.id,
      rideRequestId: trip.rideRequestId,
      customerId: trip.customerId,
      partnerId: trip.partnerId,
      categoryId: trip.categoryId,
      status: trip.status as RideStatus,
      pickupAddress: reqRow?.pickupAddress ?? '',
      dropoffAddress: reqRow?.dropoffAddress ?? '',
      estimatedFare: reqRow?.estimatedFare ?? '0.00',
      finalFare: trip.finalFare,
      currency: trip.currency,
      createdAt: trip.createdAt.toISOString(),
    };
  }

  @Get('mine')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiCookieAuth('allgo.session_token')
  async listCustomerRides(@CurrentIdentity() identity: AuthenticatedIdentity) {
    if (!identity.customerProfile) {
      return [];
    }
    const db = getDb();
    return db
      .select()
      .from(rideRequests)
      .where(eq(rideRequests.customerId, identity.customerProfile.id))
      .orderBy(desc(rideRequests.createdAt))
      .limit(30);
  }
}
