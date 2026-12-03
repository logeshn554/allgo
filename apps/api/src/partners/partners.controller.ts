import { ApiBearerAuth, ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  APP_IDS,
  DELIVERY_JOB_STATUSES,
  ORDER_STATUSES,
  type DeliveryJobStatus,
} from '@org/constants';
import {
  and,
  deliveryAssignments,
  deliveryJobs,
  deliveryProofs,
  deliveryTrackingEvents,
  desc,
  eq,
  getDb,
  mobilityPartnerProfiles,
  orders,
  orderStatusHistory,
  partnerAvailability,
  partnerEarnings,
  partnerLocationUpdates,
  partnerServiceCapabilities,
  partnerVehicles,
  userAppAccess,
} from '@org/database';
import { canTransitionDeliveryJob } from '@org/domain';
import { assertPartnerOwnership } from '@org/permissions';
import type { AuthenticatedIdentity } from '@org/types';
import { partnerAvailabilitySchema, partnerOnboardingSchema } from '@org/validation';
import { z } from 'zod';
import { AuthGuard, CurrentIdentity } from '../common/auth.guard';
import { ZodValidationPipe } from '../common/zod-validation.pipe';

const locationUpdateSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  heading: z.number().optional(),
  speedKmh: z.number().optional(),
  activeJobType: z.enum(['delivery', 'ride']).optional(),
  activeJobId: z.string().uuid().optional(),
});

const deliveryProofSchema = z.object({
  recipientName: z.string().min(1).max(120).optional(),
  photoUrl: z.string().url().optional(),
  notes: z.string().max(300).optional(),
});

@ApiTags('Partners')
@ApiBearerAuth()
@ApiCookieAuth('allgo.session_token')
@Controller('partners')
@UseGuards(AuthGuard)
export class PartnersController {
  @Get('me')
  getMyPartnerProfile(@CurrentIdentity() identity: AuthenticatedIdentity) {
    return identity.mobilityPartner;
  }

  @Post('onboard')
  async onboardPartner(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Body(new ZodValidationPipe(partnerOnboardingSchema))
    body: z.infer<typeof partnerOnboardingSchema>,
  ) {
    const db = getDb();
    return db.transaction(async (tx) => {
      const [partner] = await tx
        .insert(mobilityPartnerProfiles)
        .values({
          userId: identity.userId,
          fullName: body.fullName,
          city: body.city,
          serviceLatitude: body.serviceLatitude,
          serviceLongitude: body.serviceLongitude,
          verificationStatus: 'pending',
          status: 'active',
        })
        .onConflictDoUpdate({
          target: mobilityPartnerProfiles.userId,
          set: {
            fullName: body.fullName,
            city: body.city,
            serviceLatitude: body.serviceLatitude,
            serviceLongitude: body.serviceLongitude,
          },
        })
        .returning();

      await tx
        .insert(partnerServiceCapabilities)
        .values(
          body.capabilities.map((cap) => ({
            partnerId: partner.id,
            capability: cap,
            isApproved: false,
            isEnabled: true,
          })),
        )
        .onConflictDoNothing();

      const [vehicle] = await tx
        .insert(partnerVehicles)
        .values({
          partnerId: partner.id,
          vehicleType: body.vehicle.vehicleType,
          make: body.vehicle.make,
          model: body.vehicle.model,
          registrationNumber: body.vehicle.registrationNumber.toUpperCase(),
          color: body.vehicle.color ?? null,
          verificationStatus: 'pending',
        })
        .onConflictDoNothing()
        .returning();

      await tx
        .insert(partnerAvailability)
        .values({
          partnerId: partner.id,
          isOnline: false,
          activeCapability: body.capabilities[0],
          currentLatitude: body.serviceLatitude,
          currentLongitude: body.serviceLongitude,
        })
        .onConflictDoNothing();

      await tx
        .insert(userAppAccess)
        .values({
          userId: identity.userId,
          appId: APP_IDS.DRIVER,
          status: 'active',
          onboardingCompleted: true,
        })
        .onConflictDoUpdate({
          target: [userAppAccess.userId, userAppAccess.appId],
          set: { status: 'active', onboardingCompleted: true },
        });

      return { partner, vehicle };
    });
  }

  @Patch('availability')
  async updateAvailability(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Body(new ZodValidationPipe(partnerAvailabilitySchema))
    body: z.infer<typeof partnerAvailabilitySchema>,
  ) {
    if (!identity.mobilityPartner) {
      throw new BadRequestException('Complete partner onboarding first');
    }
    const db = getDb();
    const [updated] = await db
      .update(partnerAvailability)
      .set({
        isOnline: body.isOnline,
        ...(body.activeCapability ? { activeCapability: body.activeCapability } : {}),
        ...(body.latitude !== undefined ? { currentLatitude: body.latitude } : {}),
        ...(body.longitude !== undefined ? { currentLongitude: body.longitude } : {}),
        lastHeartbeatAt: new Date(),
      })
      .where(eq(partnerAvailability.partnerId, identity.mobilityPartner.id))
      .returning();

    return updated;
  }

  @Post('location')
  async recordLocation(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Body(new ZodValidationPipe(locationUpdateSchema))
    body: z.infer<typeof locationUpdateSchema>,
  ) {
    if (!identity.mobilityPartner) {
      throw new BadRequestException('Partner profile required');
    }
    const db = getDb();
    await db
      .update(partnerAvailability)
      .set({
        currentLatitude: body.latitude,
        currentLongitude: body.longitude,
        lastHeartbeatAt: new Date(),
      })
      .where(eq(partnerAvailability.partnerId, identity.mobilityPartner.id));

    const [loc] = await db
      .insert(partnerLocationUpdates)
      .values({
        partnerId: identity.mobilityPartner.id,
        latitude: body.latitude,
        longitude: body.longitude,
        heading: body.heading ?? null,
        speedKmh: body.speedKmh ?? null,
        activeJobType: body.activeJobType ?? null,
        activeJobId: body.activeJobId ?? null,
      })
      .returning();
    return loc;
  }

  @Get('deliveries/available')
  async listAvailableDeliveries(@CurrentIdentity() identity: AuthenticatedIdentity) {
    if (!identity.mobilityPartner) {
      return [];
    }
    const db = getDb();
    return db
      .select()
      .from(deliveryJobs)
      .where(eq(deliveryJobs.status, DELIVERY_JOB_STATUSES.PENDING_ASSIGNMENT))
      .orderBy(desc(deliveryJobs.createdAt))
      .limit(25);
  }

  @Post('deliveries/:jobId/accept')
  async acceptDeliveryJob(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param('jobId') jobId: string,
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
      const [job] = await tx
        .update(deliveryJobs)
        .set({
          partnerId,
          status: DELIVERY_JOB_STATUSES.ACCEPTED,
        })
        .where(
          and(
            eq(deliveryJobs.id, jobId),
            eq(deliveryJobs.status, DELIVERY_JOB_STATUSES.PENDING_ASSIGNMENT),
          ),
        )
        .returning();

      if (!job) {
        throw new BadRequestException('Delivery job is no longer available');
      }

      await tx.insert(deliveryAssignments).values({
        deliveryJobId: job.id,
        partnerId,
        status: 'accepted',
        respondedAt: new Date(),
      });

      await tx
        .update(orders)
        .set({ status: ORDER_STATUSES.PARTNER_ASSIGNED })
        .where(eq(orders.id, job.orderId));

      await tx.insert(deliveryTrackingEvents).values({
        deliveryJobId: job.id,
        status: DELIVERY_JOB_STATUSES.ACCEPTED,
        note: 'Partner accepted delivery job',
      });

      return job;
    });
  }

  @Post('deliveries/:jobId/pickup')
  async pickupDeliveryJob(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param('jobId') jobId: string,
  ) {
    if (!identity.mobilityPartner) {
      throw new BadRequestException('Partner profile required');
    }
    const db = getDb();
    const [job] = await db.select().from(deliveryJobs).where(eq(deliveryJobs.id, jobId)).limit(1);

    if (!job || !job.partnerId) {
      throw new NotFoundException('Delivery job not found');
    }
    assertPartnerOwnership(identity, job.partnerId);

    if (
      !canTransitionDeliveryJob(job.status as DeliveryJobStatus, DELIVERY_JOB_STATUSES.PICKED_UP)
    ) {
      throw new BadRequestException('Cannot mark job picked up from current state');
    }

    return db.transaction(async (tx) => {
      const [updated] = await tx
        .update(deliveryJobs)
        .set({
          status: DELIVERY_JOB_STATUSES.PICKED_UP,
          pickedUpAt: new Date(),
        })
        .where(eq(deliveryJobs.id, job.id))
        .returning();

      await tx
        .update(orders)
        .set({ status: ORDER_STATUSES.PICKED_UP })
        .where(eq(orders.id, job.orderId));

      await tx.insert(orderStatusHistory).values({
        orderId: job.orderId,
        fromStatus: ORDER_STATUSES.PARTNER_ASSIGNED,
        toStatus: ORDER_STATUSES.PICKED_UP,
        changedByUserId: identity.userId,
      });

      return updated;
    });
  }

  @Post('deliveries/:jobId/complete')
  async completeDeliveryJob(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param('jobId') jobId: string,
    @Body(new ZodValidationPipe(deliveryProofSchema))
    body: z.infer<typeof deliveryProofSchema>,
  ) {
    if (!identity.mobilityPartner) {
      throw new BadRequestException('Partner profile required');
    }
    const db = getDb();
    const [job] = await db.select().from(deliveryJobs).where(eq(deliveryJobs.id, jobId)).limit(1);

    if (!job || !job.partnerId) {
      throw new NotFoundException('Delivery job not found');
    }
    assertPartnerOwnership(identity, job.partnerId);

    return db.transaction(async (tx) => {
      const [updated] = await tx
        .update(deliveryJobs)
        .set({
          status: DELIVERY_JOB_STATUSES.DELIVERED,
          deliveredAt: new Date(),
        })
        .where(eq(deliveryJobs.id, job.id))
        .returning();

      await tx.insert(deliveryProofs).values({
        deliveryJobId: job.id,
        recipientName: body.recipientName ?? null,
        photoUrl: body.photoUrl ?? null,
        notes: body.notes ?? null,
      });

      await tx
        .update(orders)
        .set({ status: ORDER_STATUSES.DELIVERED })
        .where(eq(orders.id, job.orderId));

      await tx.insert(partnerEarnings).values({
        partnerId: job.partnerId!,
        sourceType: 'delivery',
        sourceId: job.id,
        grossAmount: job.payoutAmount,
        platformCommission: '0.00',
        netAmount: job.payoutAmount,
        currency: job.currency,
      });

      return updated;
    });
  }

  @Get('earnings')
  async listEarnings(@CurrentIdentity() identity: AuthenticatedIdentity) {
    if (!identity.mobilityPartner) {
      return [];
    }
    const db = getDb();
    return db
      .select()
      .from(partnerEarnings)
      .where(eq(partnerEarnings.partnerId, identity.mobilityPartner.id))
      .orderBy(desc(partnerEarnings.createdAt))
      .limit(50);
  }
}
