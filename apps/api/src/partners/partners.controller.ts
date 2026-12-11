import { ApiBearerAuth, ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  APP_IDS,
  DELIVERY_JOB_STATUSES,
  DELIVERY_STOP_STATUSES,
  DELIVERY_STOP_TYPES,
  ORDER_STATUSES,
  PARTNER_CAPABILITIES,
  RIDE_HANDOFF_WINDOW_SECONDS,
  type DeliveryJobStatus,
} from '@org/constants';
import {
  and,
  asc,
  customerProfiles,
  deliveryAssignments,
  deliveryJobs,
  deliveryProofs,
  deliveryStops,
  deliveryTrackingEvents,
  desc,
  eq,
  getDb,
  mobilityPartnerProfiles,
  ne,
  orderBundles,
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
  rideTrips,
  sql,
  stores,
  userAppAccess,
} from '@org/database';
import { canTransitionDeliveryJob, isRideHandoffWindowActive } from '@org/domain';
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
import { RealtimeService } from '../notifications/realtime.service';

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
  constructor(private readonly realtime: RealtimeService) {}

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
            verificationStatus: sql`CASE WHEN ${mobilityPartnerProfiles.verificationStatus} = 'rejected' THEN 'pending' ELSE ${mobilityPartnerProfiles.verificationStatus} END`,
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
    const [partnerRow] = await db
      .select({
        verificationStatus: mobilityPartnerProfiles.verificationStatus,
        status: mobilityPartnerProfiles.status,
      })
      .from(mobilityPartnerProfiles)
      .where(eq(mobilityPartnerProfiles.id, identity.mobilityPartner.id))
      .limit(1);
    if (!partnerRow || partnerRow.status !== 'active') {
      throw new ForbiddenException('Partner account is not active');
    }
    if (body.isOnline && partnerRow.verificationStatus !== 'approved') {
      throw new ForbiddenException('Partner account must be approved by admin before going online');
    }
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

    // Push live driver coordinates to customers & merchants with active jobs/rides
    void this.broadcastDriverLocation(identity.mobilityPartner.id, {
      latitude: body.latitude,
      longitude: body.longitude,
      heading: body.heading ?? null,
      speedKmh: body.speedKmh ?? null,
    });

    return loc;
  }

  private async broadcastDriverLocation(
    partnerId: string,
    coords: {
      latitude: number;
      longitude: number;
      heading: number | null;
      speedKmh: number | null;
    },
  ): Promise<void> {
    try {
      const db = getDb();
      const activeJobs = await db
        .select()
        .from(deliveryJobs)
        .where(eq(deliveryJobs.partnerId, partnerId))
        .limit(10);

      for (const job of activeJobs) {
        if (
          job.status === DELIVERY_JOB_STATUSES.ACCEPTED ||
          job.status === DELIVERY_JOB_STATUSES.ARRIVED_AT_MERCHANT ||
          job.status === DELIVERY_JOB_STATUSES.PICKED_UP ||
          job.status === DELIVERY_JOB_STATUSES.ARRIVED_AT_CUSTOMER
        ) {
          const payload = {
            deliveryJobId: job.id,
            status: job.status,
            ...coords,
            updatedAt: new Date().toISOString(),
          };
          if (job.orderId) {
            await this.realtime.notifyOrderParties({
              orderId: job.orderId,
              eventType: 'driver.location_updated',
              customerTitle: 'Driver Location Updated',
              customerBody: 'Live location updated',
              merchantTitle: 'Driver Location Updated',
              merchantBody: 'Live location updated',
              payload,
              persist: false,
            });
          } else if (job.bundleId) {
            await this.realtime.notifyBundleParties({
              bundleId: job.bundleId,
              eventType: 'driver.location_updated',
              customerTitle: 'Driver Location Updated',
              customerBody: 'Live location updated',
              merchantTitle: 'Driver Location Updated',
              merchantBody: 'Live location updated',
              payload,
              persist: false,
            });
          }
        }
      }

      const activeTrips = await db
        .select({
          id: rideTrips.id,
          status: rideTrips.status,
          customerUserId: customerProfiles.userId,
        })
        .from(rideTrips)
        .innerJoin(customerProfiles, eq(rideTrips.customerId, customerProfiles.id))
        .where(eq(rideTrips.partnerId, partnerId))
        .limit(5);

      for (const trip of activeTrips) {
        if (trip.status !== 'completed' && !trip.status.startsWith('cancelled')) {
          this.realtime.emitToUser({
            userId: trip.customerUserId,
            appId: APP_IDS.CUSTOMER,
            eventType: 'driver.location_updated',
            title: 'Driver Location Updated',
            body: 'Live ride location updated',
            payload: {
              tripId: trip.id,
              status: trip.status,
              ...coords,
              updatedAt: new Date().toISOString(),
            },
          });
        }
      }
    } catch {
      // Non-fatal telemetry broadcast
    }
  }

  @Get('deliveries/active')
  async listActiveDeliveries(@CurrentIdentity() identity: AuthenticatedIdentity) {
    if (!identity.mobilityPartner) {
      return [];
    }
    const db = getDb();
    const rows = await db
      .select()
      .from(deliveryJobs)
      .where(eq(deliveryJobs.partnerId, identity.mobilityPartner.id))
      .orderBy(desc(deliveryJobs.createdAt))
      .limit(20);
    return rows.filter(
      (j) =>
        j.status === DELIVERY_JOB_STATUSES.ACCEPTED ||
        j.status === DELIVERY_JOB_STATUSES.ARRIVED_AT_MERCHANT ||
        j.status === DELIVERY_JOB_STATUSES.PICKED_UP ||
        j.status === DELIVERY_JOB_STATUSES.ARRIVED_AT_CUSTOMER,
    );
  }

  @Get('deliveries/available')
  async listAvailableDeliveries(@CurrentIdentity() identity: AuthenticatedIdentity) {
    if (!identity.mobilityPartner) {
      return [];
    }
    if (identity.mobilityPartner.verificationStatus !== 'approved') {
      return [];
    }
    const db = getDb();
    const [partnerRow] = await db
      .select({ status: mobilityPartnerProfiles.status })
      .from(mobilityPartnerProfiles)
      .where(eq(mobilityPartnerProfiles.id, identity.mobilityPartner.id))
      .limit(1);
    if (!partnerRow || partnerRow.status !== 'active') {
      return [];
    }
    const [deliveryCap] = await db
      .select({ id: partnerServiceCapabilities.id })
      .from(partnerServiceCapabilities)
      .where(
        and(
          eq(partnerServiceCapabilities.partnerId, identity.mobilityPartner.id),
          eq(partnerServiceCapabilities.capability, PARTNER_CAPABILITIES.DELIVERY),
          eq(partnerServiceCapabilities.isEnabled, true),
        ),
      )
      .limit(1);
    if (!deliveryCap) {
      return [];
    }

    const declinedRows = await db
      .select({ deliveryJobId: deliveryAssignments.deliveryJobId })
      .from(deliveryAssignments)
      .where(
        and(
          eq(deliveryAssignments.partnerId, identity.mobilityPartner.id),
          eq(deliveryAssignments.status, 'declined'),
        ),
      );
    const declinedIds = new Set(declinedRows.map((r) => r.deliveryJobId));

    const openJobs = await db
      .select()
      .from(deliveryJobs)
      .where(eq(deliveryJobs.status, DELIVERY_JOB_STATUSES.PENDING_ASSIGNMENT))
      .orderBy(desc(deliveryJobs.createdAt))
      .limit(40);

    return openJobs.filter((j) => !declinedIds.has(j.id)).slice(0, 25);
  }

  @Post('deliveries/:jobId/decline')
  async declineDeliveryJob(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param('jobId', ParseUUIDPipe) jobId: string,
  ) {
    if (!identity.mobilityPartner) {
      throw new BadRequestException('Partner profile required');
    }
    const db = getDb();
    const [job] = await db.select().from(deliveryJobs).where(eq(deliveryJobs.id, jobId)).limit(1);
    if (!job) {
      throw new NotFoundException('Delivery job not found');
    }
    const [existing] = await db
      .select({ id: deliveryAssignments.id })
      .from(deliveryAssignments)
      .where(
        and(
          eq(deliveryAssignments.deliveryJobId, job.id),
          eq(deliveryAssignments.partnerId, identity.mobilityPartner.id),
          eq(deliveryAssignments.status, 'declined'),
        ),
      )
      .limit(1);
    if (!existing) {
      await db.insert(deliveryAssignments).values({
        deliveryJobId: job.id,
        partnerId: identity.mobilityPartner.id,
        status: 'declined',
        respondedAt: new Date(),
      });
    }
    return { declined: true, deliveryJobId: job.id };
  }

  @Post('deliveries/:jobId/accept')
  async acceptDeliveryJob(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param('jobId', ParseUUIDPipe) jobId: string,
  ) {
    if (!identity.mobilityPartner) {
      throw new BadRequestException('Partner profile required');
    }
    if (identity.mobilityPartner.verificationStatus !== 'approved') {
      throw new BadRequestException('Partner account must be approved by admin');
    }
    const partnerId = identity.mobilityPartner.id;
    const db = getDb();
    const [partnerRow] = await db
      .select({ status: mobilityPartnerProfiles.status })
      .from(mobilityPartnerProfiles)
      .where(eq(mobilityPartnerProfiles.id, partnerId))
      .limit(1);
    if (!partnerRow || partnerRow.status !== 'active') {
      throw new ForbiddenException('Partner account is not active');
    }
    const [deliveryCap] = await db
      .select({ id: partnerServiceCapabilities.id })
      .from(partnerServiceCapabilities)
      .where(
        and(
          eq(partnerServiceCapabilities.partnerId, partnerId),
          eq(partnerServiceCapabilities.capability, PARTNER_CAPABILITIES.DELIVERY),
          eq(partnerServiceCapabilities.isEnabled, true),
        ),
      )
      .limit(1);
    if (!deliveryCap) {
      throw new ForbiddenException('Delivery capability is not enabled for this partner');
    }

    return db
      .transaction(async (tx) => {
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

        if (job.orderId) {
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
        } else if (job.bundleId) {
          await tx
            .update(orders)
            .set({ status: ORDER_STATUSES.PARTNER_ASSIGNED })
            .where(eq(orders.bundleId, job.bundleId));
        }

        await tx.insert(deliveryTrackingEvents).values({
          deliveryJobId: job.id,
          status: DELIVERY_JOB_STATUSES.ACCEPTED,
          note: 'Partner accepted delivery job',
        });

        return job;
      })
      .then(async (job) => {
        const driverName = identity.mobilityPartner?.fullName ?? 'Your AllGo partner';
        if (job.orderId) {
          await this.realtime.notifyOrderParties({
            orderId: job.orderId,
            eventType: 'delivery.accepted',
            customerTitle: 'Driver Assigned',
            customerBody: `${driverName} is heading to the store to pick up your order.`,
            merchantTitle: 'Driver Assigned',
            merchantBody: `${driverName} accepted pickup for order #${job.orderId.slice(0, 8)}.`,
            payload: { deliveryJobId: job.id, status: DELIVERY_JOB_STATUSES.ACCEPTED },
          });
        } else if (job.bundleId) {
          await this.realtime.notifyBundleParties({
            bundleId: job.bundleId,
            eventType: 'delivery.accepted',
            customerTitle: 'Driver Assigned',
            customerBody: `${driverName} is heading to pick up your bundled order.`,
            merchantTitle: 'Driver Assigned',
            merchantBody: `${driverName} accepted bundled pickup.`,
            payload: { deliveryJobId: job.id, status: DELIVERY_JOB_STATUSES.ACCEPTED },
          });
        }
        return job;
      });
  }

  @Post('deliveries/:jobId/arrived-at-merchant')
  async arrivedAtMerchant(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param('jobId', ParseUUIDPipe) jobId: string,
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
      !canTransitionDeliveryJob(
        job.status as DeliveryJobStatus,
        DELIVERY_JOB_STATUSES.ARRIVED_AT_MERCHANT,
      )
    ) {
      throw new BadRequestException('Cannot mark arrived at merchant from current state');
    }

    const [updated] = await db
      .update(deliveryJobs)
      .set({ status: DELIVERY_JOB_STATUSES.ARRIVED_AT_MERCHANT })
      .where(eq(deliveryJobs.id, job.id))
      .returning();

    await db.insert(deliveryTrackingEvents).values({
      deliveryJobId: job.id,
      status: DELIVERY_JOB_STATUSES.ARRIVED_AT_MERCHANT,
      note: 'Partner arrived at store for pickup',
    });

    const driverName = identity.mobilityPartner.fullName;
    if (job.orderId) {
      await this.realtime.notifyOrderParties({
        orderId: job.orderId,
        eventType: 'delivery.arrived_at_merchant',
        customerTitle: 'Driver at Store',
        customerBody: `${driverName} arrived at the store to collect your order.`,
        merchantTitle: 'Driver Arrived for Pickup',
        merchantBody: `${driverName} is at your store to pick up order #${job.orderId.slice(0, 8)}.`,
        payload: { deliveryJobId: job.id, status: DELIVERY_JOB_STATUSES.ARRIVED_AT_MERCHANT },
      });
    } else if (job.bundleId) {
      await this.realtime.notifyBundleParties({
        bundleId: job.bundleId,
        eventType: 'delivery.arrived_at_merchant',
        customerTitle: 'Driver at Store',
        customerBody: `${driverName} arrived at the store for your bundle.`,
        merchantTitle: 'Driver Arrived for Bundle Pickup',
        merchantBody: `${driverName} arrived at your store for bundled pickup.`,
        payload: { deliveryJobId: job.id, status: DELIVERY_JOB_STATUSES.ARRIVED_AT_MERCHANT },
      });
    }

    return updated;
  }

  @Post('deliveries/:jobId/pickup')
  async pickupDeliveryJob(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param('jobId', ParseUUIDPipe) jobId: string,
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

    return db
      .transaction(async (tx) => {
        const [updated] = await tx
          .update(deliveryJobs)
          .set({
            status: DELIVERY_JOB_STATUSES.PICKED_UP,
            pickedUpAt: new Date(),
          })
          .where(eq(deliveryJobs.id, job.id))
          .returning();

        if (job.orderId) {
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
        } else if (job.bundleId) {
          await tx
            .update(orders)
            .set({ status: ORDER_STATUSES.PICKED_UP })
            .where(eq(orders.bundleId, job.bundleId));
        }

        await tx.insert(deliveryTrackingEvents).values({
          deliveryJobId: job.id,
          status: DELIVERY_JOB_STATUSES.PICKED_UP,
          note: 'Partner picked up delivery job',
        });

        return updated;
      })
      .then(async (updated) => {
        const driverName = identity.mobilityPartner?.fullName ?? 'Your AllGo partner';
        if (job.orderId) {
          await this.realtime.notifyOrderParties({
            orderId: job.orderId,
            eventType: 'delivery.picked_up',
            customerTitle: 'Order Picked Up',
            customerBody: `${driverName} picked up your order and is on the way!`,
            merchantTitle: 'Order Picked Up',
            merchantBody: `${driverName} picked up order #${job.orderId.slice(0, 8)}.`,
            payload: { deliveryJobId: job.id, status: DELIVERY_JOB_STATUSES.PICKED_UP },
          });
        } else if (job.bundleId) {
          await this.realtime.notifyBundleParties({
            bundleId: job.bundleId,
            eventType: 'delivery.picked_up',
            customerTitle: 'Bundle Picked Up',
            customerBody: `${driverName} picked up your bundled orders and is heading to you!`,
            merchantTitle: 'Bundle Picked Up',
            merchantBody: `${driverName} picked up bundled order.`,
            payload: { deliveryJobId: job.id, status: DELIVERY_JOB_STATUSES.PICKED_UP },
          });
        }
        return updated;
      });
  }

  @Post('deliveries/:jobId/arrived-at-customer')
  async arrivedAtCustomer(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param('jobId', ParseUUIDPipe) jobId: string,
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
      !canTransitionDeliveryJob(
        job.status as DeliveryJobStatus,
        DELIVERY_JOB_STATUSES.ARRIVED_AT_CUSTOMER,
      )
    ) {
      throw new BadRequestException('Cannot mark arrived at customer from current state');
    }

    const updated = await db.transaction(async (tx) => {
      const [row] = await tx
        .update(deliveryJobs)
        .set({ status: DELIVERY_JOB_STATUSES.ARRIVED_AT_CUSTOMER })
        .where(eq(deliveryJobs.id, job.id))
        .returning();

      if (job.orderId) {
        await tx
          .update(orders)
          .set({ status: ORDER_STATUSES.IN_TRANSIT })
          .where(eq(orders.id, job.orderId));
      } else if (job.bundleId) {
        await tx
          .update(orders)
          .set({ status: ORDER_STATUSES.IN_TRANSIT })
          .where(eq(orders.bundleId, job.bundleId));
      }

      await tx.insert(deliveryTrackingEvents).values({
        deliveryJobId: job.id,
        status: DELIVERY_JOB_STATUSES.ARRIVED_AT_CUSTOMER,
        note: 'Partner arrived at customer dropoff',
      });

      return row;
    });

    const driverName = identity.mobilityPartner.fullName;
    if (job.orderId) {
      await this.realtime.notifyOrderParties({
        orderId: job.orderId,
        eventType: 'delivery.arrived_at_customer',
        customerTitle: 'Driver Has Arrived',
        customerBody: `${driverName} has arrived at your drop-off location.`,
        payload: { deliveryJobId: job.id, status: DELIVERY_JOB_STATUSES.ARRIVED_AT_CUSTOMER },
      });
    } else if (job.bundleId) {
      await this.realtime.notifyBundleParties({
        bundleId: job.bundleId,
        eventType: 'delivery.arrived_at_customer',
        customerTitle: 'Driver Has Arrived',
        customerBody: `${driverName} has arrived with your bundled delivery.`,
        payload: { deliveryJobId: job.id, status: DELIVERY_JOB_STATUSES.ARRIVED_AT_CUSTOMER },
      });
    }

    return updated;
  }

  @Post('deliveries/:jobId/complete')
  async completeDeliveryJob(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param('jobId', ParseUUIDPipe) jobId: string,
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

    const [rideCap] = await db
      .select()
      .from(partnerServiceCapabilities)
      .where(
        and(
          eq(partnerServiceCapabilities.partnerId, job.partnerId),
          eq(partnerServiceCapabilities.capability, PARTNER_CAPABILITIES.RIDE),
          eq(partnerServiceCapabilities.isEnabled, true),
        ),
      )
      .limit(1);

    const now = new Date();
    const rideHandoffEligible = Boolean(rideCap);
    const rideHandoffExpiresAt = rideHandoffEligible
      ? new Date(now.getTime() + RIDE_HANDOFF_WINDOW_SECONDS * 1000)
      : null;

    return db
      .transaction(async (tx) => {
        const [updated] = await tx
          .update(deliveryJobs)
          .set({
            status: DELIVERY_JOB_STATUSES.DELIVERED,
            deliveredAt: now,
            rideHandoffEligible,
            rideHandoffExpiresAt,
          })
          .where(and(eq(deliveryJobs.id, job.id), eq(deliveryJobs.status, job.status)))
          .returning();

        if (!updated) {
          throw new BadRequestException('Delivery job was already completed or updated');
        }

        await tx.insert(deliveryProofs).values({
          deliveryJobId: job.id,
          recipientName: body.recipientName ?? null,
          photoUrl: body.photoUrl ?? null,
          otpVerified: body.otpVerified ?? null,
          notes: body.notes ?? null,
        });

        if (job.orderId) {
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
        } else if (job.bundleId) {
          const bundleOrders = await tx
            .update(orders)
            .set({ status: ORDER_STATUSES.DELIVERED })
            .where(eq(orders.bundleId, job.bundleId))
            .returning({ id: orders.id });

          await tx
            .update(orderBundles)
            .set({ status: ORDER_STATUSES.DELIVERED })
            .where(eq(orderBundles.id, job.bundleId));

          if (bundleOrders.length > 0) {
            await tx.insert(orderStatusHistory).values(
              bundleOrders.map((bo) => ({
                orderId: bo.id,
                fromStatus: ORDER_STATUSES.PICKED_UP,
                toStatus: ORDER_STATUSES.DELIVERED,
                changedByUserId: identity.userId,
              })),
            );
          }
        }

        await tx
          .update(deliveryStops)
          .set({ status: DELIVERY_STOP_STATUSES.COMPLETED, completedAt: now })
          .where(
            and(
              eq(deliveryStops.deliveryJobId, job.id),
              eq(deliveryStops.stopType, DELIVERY_STOP_TYPES.DROPOFF),
            ),
          );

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
      })
      .then(async (updated) => {
        if (job.orderId) {
          await this.realtime.notifyOrderParties({
            orderId: job.orderId,
            eventType: 'delivery.delivered',
            customerTitle: 'Order Delivered!',
            customerBody: rideHandoffEligible
              ? 'Your order has been delivered. Need a ride with the same driver? Tap within 3 mins!'
              : 'Your AllGo order has been delivered. Enjoy!',
            merchantTitle: 'Order Delivered',
            merchantBody: `Order #${job.orderId.slice(0, 8)} was delivered successfully.`,
            payload: {
              deliveryJobId: job.id,
              status: DELIVERY_JOB_STATUSES.DELIVERED,
              rideHandoffEligible,
              rideHandoffExpiresAt: rideHandoffExpiresAt?.toISOString() ?? null,
            },
          });
        } else if (job.bundleId) {
          await this.realtime.notifyBundleParties({
            bundleId: job.bundleId,
            eventType: 'delivery.delivered',
            customerTitle: 'Bundled Order Delivered!',
            customerBody: 'All items in your bundled delivery have arrived.',
            merchantTitle: 'Bundled Order Delivered',
            merchantBody: 'Bundled order was delivered successfully.',
            payload: {
              deliveryJobId: job.id,
              status: DELIVERY_JOB_STATUSES.DELIVERED,
              rideHandoffEligible,
              rideHandoffExpiresAt: rideHandoffExpiresAt?.toISOString() ?? null,
            },
          });
        }
        return updated;
      });
  }

  @Get('deliveries/:jobId/stops')
  async listDeliveryStops(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param('jobId', ParseUUIDPipe) jobId: string,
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

    const rows = await db
      .select({
        stop: deliveryStops,
        storeName: stores.name,
      })
      .from(deliveryStops)
      .leftJoin(stores, eq(deliveryStops.storeId, stores.id))
      .where(eq(deliveryStops.deliveryJobId, job.id))
      .orderBy(asc(deliveryStops.sequence));

    return rows.map(({ stop, storeName }) => ({
      ...stop,
      stopSequence: stop.sequence,
      storeName: storeName ?? stop.addressLabel,
      orderType: stop.stopType,
    }));
  }

  @Post('deliveries/:jobId/stops/:stopId/complete')
  async completeDeliveryStop(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param('jobId', ParseUUIDPipe) jobId: string,
    @Param('stopId', ParseUUIDPipe) stopId: string,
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

    const [stop] = await db
      .select()
      .from(deliveryStops)
      .where(and(eq(deliveryStops.id, stopId), eq(deliveryStops.deliveryJobId, job.id)))
      .limit(1);
    if (!stop) {
      throw new NotFoundException('Delivery stop not found');
    }

    const now = new Date();
    return db
      .transaction(async (tx) => {
        const [updatedStop] = await tx
          .update(deliveryStops)
          .set({
            status: DELIVERY_STOP_STATUSES.COMPLETED,
            completedAt: now,
          })
          .where(eq(deliveryStops.id, stop.id))
          .returning();

        if (stop.stopType === DELIVERY_STOP_TYPES.PICKUP && stop.orderId) {
          await tx
            .update(orders)
            .set({ status: ORDER_STATUSES.PICKED_UP })
            .where(eq(orders.id, stop.orderId));

          await tx.insert(orderStatusHistory).values({
            orderId: stop.orderId,
            fromStatus: ORDER_STATUSES.PARTNER_ASSIGNED,
            toStatus: ORDER_STATUSES.PICKED_UP,
            changedByUserId: identity.userId,
          });
        }

        const remainingPickups = await tx
          .select()
          .from(deliveryStops)
          .where(
            and(
              eq(deliveryStops.deliveryJobId, job.id),
              eq(deliveryStops.stopType, DELIVERY_STOP_TYPES.PICKUP),
            ),
          );

        const allPickupsDone = remainingPickups.every(
          (s) => s.id === stop.id || s.status === DELIVERY_STOP_STATUSES.COMPLETED,
        );
        if (
          allPickupsDone &&
          (job.status === DELIVERY_JOB_STATUSES.ACCEPTED ||
            job.status === DELIVERY_JOB_STATUSES.ARRIVED_AT_MERCHANT)
        ) {
          await tx
            .update(deliveryJobs)
            .set({ status: DELIVERY_JOB_STATUSES.PICKED_UP, pickedUpAt: now })
            .where(and(eq(deliveryJobs.id, job.id), eq(deliveryJobs.status, job.status)));
        }

        return updatedStop;
      })
      .then(async (updatedStop) => {
        if (stop.orderId) {
          await this.realtime.notifyOrderParties({
            orderId: stop.orderId,
            eventType: 'delivery.stop_completed',
            customerTitle:
              stop.stopType === DELIVERY_STOP_TYPES.PICKUP
                ? 'Store Pickup Completed'
                : 'Stop Completed',
            customerBody:
              stop.stopType === DELIVERY_STOP_TYPES.PICKUP
                ? 'Your order has been picked up as part of your bundled delivery.'
                : 'Your delivery stop is complete.',
            merchantTitle: 'Pickup Completed',
            merchantBody: `Driver completed pickup for order #${stop.orderId.slice(0, 8)}.`,
            payload: { deliveryJobId: job.id, stopId: stop.id, stopType: stop.stopType },
          });
        }
        return updatedStop;
      });
  }

  @Get('deliveries/:jobId/ride-eligibility')
  async getRideHandoffEligibility(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param('jobId', ParseUUIDPipe) jobId: string,
  ) {
    const db = getDb();
    const [job] = await db.select().from(deliveryJobs).where(eq(deliveryJobs.id, jobId)).limit(1);
    if (!job) {
      throw new NotFoundException('Delivery job not found');
    }

    const isAssignedPartner = Boolean(
      job.partnerId && identity.mobilityPartner?.id === job.partnerId,
    );
    let isOwningCustomer = false;
    if (identity.customerProfile) {
      if (job.orderId) {
        const [ord] = await db.select().from(orders).where(eq(orders.id, job.orderId)).limit(1);
        isOwningCustomer = Boolean(ord && ord.customerId === identity.customerProfile.id);
      } else if (job.bundleId) {
        const [bnd] = await db
          .select()
          .from(orderBundles)
          .where(eq(orderBundles.id, job.bundleId))
          .limit(1);
        isOwningCustomer = Boolean(bnd && bnd.customerId === identity.customerProfile.id);
      } else if (job.customerId) {
        isOwningCustomer = job.customerId === identity.customerProfile.id;
      }
    }
    if (!isAssignedPartner && !isOwningCustomer) {
      throw new NotFoundException('Delivery job not found');
    }

    const now = new Date();
    const active =
      job.status === DELIVERY_JOB_STATUSES.DELIVERED &&
      job.rideHandoffEligible &&
      isRideHandoffWindowActive(job.rideHandoffExpiresAt, now);

    const remainingSeconds =
      active && job.rideHandoffExpiresAt
        ? Math.max(0, Math.floor((job.rideHandoffExpiresAt.getTime() - now.getTime()) / 1000))
        : 0;

    return {
      deliveryJobId: job.id,
      eligible: active,
      partnerId: active ? job.partnerId : null,
      expiresAt: job.rideHandoffExpiresAt ? job.rideHandoffExpiresAt.toISOString() : null,
      remainingSeconds,
      pickupLatitude: job.dropoffLatitude,
      pickupLongitude: job.dropoffLongitude,
    };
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

  @Get('earnings/summary')
  async getEarningsSummary(@CurrentIdentity() identity: AuthenticatedIdentity) {
    if (!identity.mobilityPartner) {
      return {
        todayTotal: '0.00',
        weekTotal: '0.00',
        totalEarnings: '0.00',
        totalPayouts: '0.00',
        availableBalance: '0.00',
        currency: 'INR',
        items: [],
      };
    }
    const db = getDb();
    const partnerId = identity.mobilityPartner.id;

    const [items, allEarnings, allPayouts] = await Promise.all([
      db
        .select()
        .from(partnerEarnings)
        .where(eq(partnerEarnings.partnerId, partnerId))
        .orderBy(desc(partnerEarnings.createdAt))
        .limit(50),
      db
        .select({
          netAmount: partnerEarnings.netAmount,
          currency: partnerEarnings.currency,
          createdAt: partnerEarnings.createdAt,
        })
        .from(partnerEarnings)
        .where(eq(partnerEarnings.partnerId, partnerId)),
      db
        .select({
          amount: partnerPayouts.amount,
          status: partnerPayouts.status,
        })
        .from(partnerPayouts)
        .where(
          and(
            eq(partnerPayouts.partnerId, partnerId),
            ne(partnerPayouts.status, 'failed'),
          ),
        ),
    ]);

    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startOfWeek = new Date(startOfToday.getTime() - 6 * 24 * 60 * 60 * 1000);

    let todaySum = 0;
    let weekSum = 0;
    let totalEarned = 0;
    let currency = 'INR';

    for (const row of allEarnings) {
      const amt = Number.parseFloat(row.netAmount) || 0;
      totalEarned += amt;
      if (row.currency) currency = row.currency;
      if (row.createdAt >= startOfToday) todaySum += amt;
      if (row.createdAt >= startOfWeek) weekSum += amt;
    }

    const totalPayouts = allPayouts.reduce((sum, p) => sum + (Number.parseFloat(p.amount) || 0), 0);
    const availableBalance = Math.max(0, totalEarned - totalPayouts);

    return {
      todayTotal: toMoneyString(todaySum),
      weekTotal: toMoneyString(weekSum),
      totalEarnings: toMoneyString(totalEarned),
      totalPayouts: toMoneyString(totalPayouts),
      availableBalance: toMoneyString(availableBalance),
      currency,
      items,
    };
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
    const partnerId = identity.mobilityPartner.id;
    const db = getDb();
    const payout = await db.transaction(async (tx) => {
      // Serialize concurrent payout requests per partner via advisory transaction lock
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${partnerId}))`);

      const [partnerRow] = await tx
        .select({ status: mobilityPartnerProfiles.status })
        .from(mobilityPartnerProfiles)
        .where(eq(mobilityPartnerProfiles.id, partnerId))
        .limit(1);
      if (!partnerRow || partnerRow.status !== 'active') {
        throw new ForbiddenException('Partner account is not active');
      }

      const [earnedRow] = await tx
        .select({
          total: sql<string>`COALESCE(SUM(${partnerEarnings.netAmount}), 0)`,
        })
        .from(partnerEarnings)
        .where(eq(partnerEarnings.partnerId, partnerId));

      const [paidRow] = await tx
        .select({
          total: sql<string>`COALESCE(SUM(${partnerPayouts.amount}), 0)`,
        })
        .from(partnerPayouts)
        .where(
          and(
            eq(partnerPayouts.partnerId, partnerId),
            ne(partnerPayouts.status, 'failed'),
          ),
        );

      const totalEarned = Number.parseFloat(earnedRow?.total ?? '0') || 0;
      const totalCommitted = Number.parseFloat(paidRow?.total ?? '0') || 0;
      const availableBalance = Math.max(0, Math.round((totalEarned - totalCommitted) * 100) / 100);

      if (body.amount > availableBalance) {
        throw new BadRequestException(
          `Requested payout exceeds available balance (${toMoneyString(availableBalance)} ${body.currency ?? 'INR'})`,
        );
      }

      const [created] = await tx
        .insert(partnerPayouts)
        .values({
          partnerId,
          amount: toMoneyString(body.amount),
          currency: body.currency ?? 'INR',
          status: 'pending',
        })
        .returning();

      return created;
    });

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
