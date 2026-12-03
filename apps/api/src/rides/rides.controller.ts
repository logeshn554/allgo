import { ApiBearerAuth, ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { RIDE_STATUSES } from '@org/constants';
import {
  and,
  desc,
  eq,
  getDb,
  partnerEarnings,
  rideAssignments,
  rideCancellations,
  rideCategories,
  rideFares,
  ridePayments,
  rideRequests,
  rideSafetyEvents,
  rideStatusHistory,
  rideTrips,
} from '@org/database';
import { calculateRideFare } from '@org/domain';
import { calculateRoadAdjustedDistanceKm, estimateTravelMinutes } from '@org/location';
import { assertCustomerOwnership, assertPartnerOwnership } from '@org/permissions';
import type { AuthenticatedIdentity } from '@org/types';
import { toMoneyString } from '@org/utils';
import { rideEstimateSchema, rideRequestSchema } from '@org/validation';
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
      reqRow.estimatedDistanceKm,
      reqRow.estimatedDurationMin,
    );

    return db.transaction(async (tx) => {
      const [updated] = await tx
        .update(rideTrips)
        .set({
          status: RIDE_STATUSES.COMPLETED,
          completedAt: new Date(),
          actualDistanceKm: reqRow.estimatedDistanceKm,
          actualDurationMin: reqRow.estimatedDurationMin,
          finalFare: toMoneyString(fare.totalFare),
        })
        .where(eq(rideTrips.id, trip.id))
        .returning();

      await tx
        .update(rideRequests)
        .set({ status: RIDE_STATUSES.COMPLETED })
        .where(eq(rideRequests.id, reqRow.id));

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
