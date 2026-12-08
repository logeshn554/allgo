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
  Query,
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
  partnerDocuments,
  partnerEarnings,
  partnerLocationUpdates,
  partnerPayouts,
  partnerRatings,
  partnerServiceCapabilities,
  partnerVehicles,
  userAppAccess,
} from '@org/database';
import { canTransitionDeliveryJob } from '@org/domain';
import { assertPartnerOwnership } from '@org/permissions';
import type {
  AuthenticatedIdentity,
  PartnerDocumentSummary,
  PartnerPayoutSummary,
  PartnerRatingSummary,
} from '@org/types';
import { toMoneyString } from '@org/utils';
import {
  deliveryProofSchema,
  paginationQuerySchema,
  partnerAvailabilitySchema,
  partnerOnboardingSchema,
  requestPayoutSchema,
  uploadPartnerDocumentSchema,
} from '@org/validation';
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

      await tx.insert(orderStatusHistory).values({
        orderId: job.orderId,
        fromStatus: ORDER_STATUSES.READY_FOR_PICKUP,
        toStatus: ORDER_STATUSES.PARTNER_ASSIGNED,
        changedByUserId: identity.userId,
      });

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

      await tx.insert(deliveryTrackingEvents).values({
        deliveryJobId: job.id,
        status: DELIVERY_JOB_STATUSES.PICKED_UP,
        note: 'Partner picked up delivery job',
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

    if (
      !canTransitionDeliveryJob(job.status as DeliveryJobStatus, DELIVERY_JOB_STATUSES.DELIVERED)
    ) {
      throw new BadRequestException('Cannot mark job delivered from current state');
    }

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
        otpVerified: body.otpVerified ?? null,
        notes: body.notes ?? null,
      });

      await tx
        .update(orders)
        .set({ status: ORDER_STATUSES.DELIVERED })
        .where(eq(orders.id, job.orderId));

      await tx.insert(orderStatusHistory).values({
        orderId: job.orderId,
        fromStatus: ORDER_STATUSES.PICKED_UP,
        toStatus: ORDER_STATUSES.DELIVERED,
        changedByUserId: identity.userId,
      });

      await tx.insert(deliveryTrackingEvents).values({
        deliveryJobId: job.id,
        status: DELIVERY_JOB_STATUSES.DELIVERED,
        note: body.notes ?? 'Delivery completed',
      });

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

  @Post('documents')
  async uploadDocument(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Body(new ZodValidationPipe(uploadPartnerDocumentSchema))
    body: z.infer<typeof uploadPartnerDocumentSchema>,
  ): Promise<PartnerDocumentSummary> {
    if (!identity.mobilityPartner) {
      throw new BadRequestException('Partner profile required');
    }
    const db = getDb();
    const [doc] = await db
      .insert(partnerDocuments)
      .values({
        partnerId: identity.mobilityPartner.id,
        documentType: body.documentType,
        documentNumber: body.documentNumber ?? null,
        documentUrl: body.documentUrl,
        status: 'pending',
      })
      .returning();

    return {
      id: doc.id,
      partnerId: doc.partnerId,
      documentType: doc.documentType,
      documentNumber: doc.documentNumber,
      documentUrl: doc.documentUrl,
      status: doc.status,
      createdAt: doc.createdAt.toISOString(),
    };
  }

  @Get('payouts')
  async listPayouts(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Query(new ZodValidationPipe(paginationQuerySchema))
    query: z.infer<typeof paginationQuerySchema>,
  ): Promise<PartnerPayoutSummary[]> {
    if (!identity.mobilityPartner) {
      throw new BadRequestException('Partner profile required');
    }
    const db = getDb();
    const rows = await db
      .select()
      .from(partnerPayouts)
      .where(eq(partnerPayouts.partnerId, identity.mobilityPartner.id))
      .orderBy(desc(partnerPayouts.createdAt))
      .limit(query.limit)
      .offset((query.page - 1) * query.limit);

    return rows.map((row) => ({
      id: row.id,
      partnerId: row.partnerId,
      amount: row.amount,
      currency: row.currency,
      status: row.status,
      referenceNumber: row.referenceNumber,
      processedAt: row.processedAt ? row.processedAt.toISOString() : null,
      createdAt: row.createdAt.toISOString(),
    }));
  }

  @Post('payouts/request')
  async requestPayout(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Body(new ZodValidationPipe(requestPayoutSchema))
    body: z.infer<typeof requestPayoutSchema>,
  ): Promise<PartnerPayoutSummary> {
    if (!identity.mobilityPartner) {
      throw new BadRequestException('Partner profile required');
    }
    if (identity.mobilityPartner.verificationStatus !== 'approved') {
      throw new BadRequestException('Partner account must be approved by admin');
    }
    const db = getDb();
    const [payout] = await db
      .insert(partnerPayouts)
      .values({
        partnerId: identity.mobilityPartner.id,
        amount: toMoneyString(body.amount),
        currency: body.currency ?? 'INR',
        status: 'pending',
      })
      .returning();

    return {
      id: payout.id,
      partnerId: payout.partnerId,
      amount: payout.amount,
      currency: payout.currency,
      status: payout.status,
      referenceNumber: payout.referenceNumber,
      processedAt: payout.processedAt ? payout.processedAt.toISOString() : null,
      createdAt: payout.createdAt.toISOString(),
    };
  }

  @Get('ratings')
  async listRatings(
    @CurrentIdentity() identity: AuthenticatedIdentity,
  ): Promise<PartnerRatingSummary[]> {
    if (!identity.mobilityPartner) {
      throw new BadRequestException('Partner profile required');
    }
    const db = getDb();
    const rows = await db
      .select()
      .from(partnerRatings)
      .where(eq(partnerRatings.partnerId, identity.mobilityPartner.id))
      .orderBy(desc(partnerRatings.createdAt))
      .limit(50);

    return rows.map((row) => ({
      id: row.id,
      partnerId: row.partnerId,
      sourceType: row.sourceType,
      sourceId: row.sourceId,
      rating: row.rating,
      feedback: row.feedback,
      createdAt: row.createdAt.toISOString(),
    }));
  }
}
