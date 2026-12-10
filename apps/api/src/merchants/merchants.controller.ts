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
  Put,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import {
  APP_IDS,
  MERCHANT_BUSINESS_TYPES,
  MERCHANT_ROLES,
  NOTIFICATION_CHANNELS,
} from '@org/constants';
import {
  and,
  brands,
  businessHours,
  eq,
  getDb,
  homeKitchenProfiles,
  merchantAccounts,
  merchantContent,
  merchantInvitations,
  merchantMembers,
  merchantVerificationDocuments,
  serviceAreas,
  storeLocations,
  stores,
  userAppAccess,
} from '@org/database';
import { dispatchNotification } from '@org/notifications';
import { assertMerchantAccess } from '@org/permissions';
import type { AuthenticatedIdentity } from '@org/types';
import { slugify } from '@org/utils';
import {
  acceptInvitationSchema,
  createBrandSchema,
  createMerchantContentSchema,
  createStoreSchema,
  inviteMerchantMemberSchema,
  merchantOnboardingSchema,
  uploadMerchantDocumentSchema,
  upsertBusinessHoursSchema,
  upsertServiceAreasSchema,
} from '@org/validation';
import { z } from 'zod';
import { AuthGuard, CurrentIdentity } from '../common/auth.guard';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { RealtimeService } from '../notifications/realtime.service';

@ApiTags('Merchants')
@ApiBearerAuth()
@ApiCookieAuth('allgo.session_token')
@Controller('merchants')
@UseGuards(AuthGuard)
export class MerchantsController {
  constructor(private readonly realtime: RealtimeService) {}

  @Get('mine')
  getMyMerchants(@CurrentIdentity() identity: AuthenticatedIdentity) {
    return identity.merchantMemberships;
  }

  @Post('onboard')
  async onboardMerchant(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Body(new ZodValidationPipe(merchantOnboardingSchema))
    body: z.infer<typeof merchantOnboardingSchema>,
  ) {
    const db = getDb();
    return db.transaction(async (tx) => {
      const slugBase = slugify(body.businessName) || 'merchant';
      const [merchant] = await tx
        .insert(merchantAccounts)
        .values({
          ownerUserId: identity.userId,
          businessName: body.businessName,
          slug: `${slugBase}-${Date.now().toString(36)}`,
          businessType: body.businessType,
          contactEmail: body.contactEmail || null,
          contactPhone: identity.phoneNumber,
          description: body.description ?? null,
          verificationStatus: 'pending',
          status: 'active',
        })
        .returning();

      let brand = null;
      if (
        body.businessType === MERCHANT_BUSINESS_TYPES.BRAND ||
        body.businessType === MERCHANT_BUSINESS_TYPES.MULTI_BRANCH
      ) {
        const [createdBrand] = await tx
          .insert(brands)
          .values({
            merchantAccountId: merchant.id,
            name: body.businessName,
            slug: `${slugify(body.businessName)}-brand-${Date.now().toString(36)}`,
            description: body.description ?? null,
          })
          .returning();
        brand = createdBrand;
      }

      const [store] = await tx
        .insert(stores)
        .values({
          merchantAccountId: merchant.id,
          brandId: brand?.id ?? null,
          name: body.storeName,
          slug: `${slugify(body.storeName)}-${Date.now().toString(36)}`,
          description: body.description ?? null,
          phone: identity.phoneNumber,
          serviceRadiusKm: body.serviceRadiusKm,
          verificationStatus: 'pending',
          isDiscoverable: false,
        })
        .returning();

      await tx.insert(storeLocations).values({
        storeId: store.id,
        addressLine1: body.addressLine1,
        city: body.city,
        state: body.state,
        postalCode: body.postalCode,
        latitude: body.latitude,
        longitude: body.longitude,
        hideExactAddress: body.businessType === MERCHANT_BUSINESS_TYPES.HOME_KITCHEN,
      });

      if (body.businessType === MERCHANT_BUSINESS_TYPES.HOME_KITCHEN) {
        await tx.insert(homeKitchenProfiles).values({
          merchantAccountId: merchant.id,
          storeId: store.id,
          chefDisplayName: body.ownerName,
          fssaiRegistrationNumber: body.fssaiLicenseNumber ?? null,
          maxDailyOrders: body.maxDailyOrders ?? 20,
        });
      }

      await tx.insert(merchantMembers).values({
        merchantAccountId: merchant.id,
        userId: identity.userId,
        role: MERCHANT_ROLES.BUSINESS_OWNER,
        brandId: brand?.id ?? null,
        storeId: null,
        status: 'active',
      });

      await tx
        .insert(userAppAccess)
        .values({
          userId: identity.userId,
          appId: APP_IDS.MERCHANT,
          status: 'active',
          onboardingCompleted: true,
        })
        .onConflictDoUpdate({
          target: [userAppAccess.userId, userAppAccess.appId],
          set: { status: 'active', onboardingCompleted: true },
        });

      return { merchant, brand, store };
    });
  }

  @Get(':merchantId/stores')
  async listMerchantStores(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
  ) {
    assertMerchantAccess(identity, merchantId, 'merchant:read');
    const db = getDb();
    const allStores = await db
      .select()
      .from(stores)
      .where(eq(stores.merchantAccountId, merchantId));

    const memberships = identity.merchantMemberships.filter(
      (m) => m.merchantAccountId === merchantId,
    );
    const hasOrgWideAccess = memberships.some((m) => !m.storeId && !m.brandId);
    if (hasOrgWideAccess) {
      return allStores;
    }
    const allowedStoreIds = new Set(memberships.map((m) => m.storeId).filter(Boolean));
    const allowedBrandIds = new Set(memberships.map((m) => m.brandId).filter(Boolean));
    return allStores.filter(
      (s) => allowedStoreIds.has(s.id) || (s.brandId ? allowedBrandIds.has(s.brandId) : false),
    );
  }

  @Post(':merchantId/brands')
  async createBrand(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Body(new ZodValidationPipe(createBrandSchema))
    body: z.infer<typeof createBrandSchema>,
  ) {
    assertMerchantAccess(identity, merchantId, 'brand:manage');
    const db = getDb();
    const [brand] = await db
      .insert(brands)
      .values({
        merchantAccountId: merchantId,
        name: body.name,
        slug: `${slugify(body.name)}-${Date.now().toString(36)}`,
        description: body.description ?? null,
        logoUrl: body.logoUrl ?? null,
        coverImageUrl: body.coverImageUrl ?? null,
      })
      .returning();
    return brand;
  }

  @Post(':merchantId/stores')
  async createStore(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Body(new ZodValidationPipe(createStoreSchema))
    body: z.infer<typeof createStoreSchema>,
  ) {
    assertMerchantAccess(identity, merchantId, 'store:create', {
      brandId: body.brandId ?? null,
    });
    const db = getDb();
    return db.transaction(async (tx) => {
      const [store] = await tx
        .insert(stores)
        .values({
          merchantAccountId: merchantId,
          brandId: body.brandId ?? null,
          name: body.name,
          slug: `${slugify(body.name)}-${Date.now().toString(36)}`,
          description: body.description ?? null,
          phone: body.phone ?? null,
          serviceRadiusKm: body.serviceRadiusKm,
          preparationTimeMinutes: body.preparationTimeMinutes,
          verificationStatus: 'pending',
          isDiscoverable: false,
        })
        .returning();

      await tx.insert(storeLocations).values({
        storeId: store.id,
        addressLine1: body.addressLine1,
        city: body.city,
        state: body.state,
        postalCode: body.postalCode,
        latitude: body.latitude,
        longitude: body.longitude,
      });

      return store;
    });
  }

  @Post(':merchantId/staff/invite')
  async inviteStaff(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Body(new ZodValidationPipe(inviteMerchantMemberSchema))
    body: z.infer<typeof inviteMerchantMemberSchema>,
  ) {
    assertMerchantAccess(identity, merchantId, 'staff:manage', {
      storeId: body.storeId ?? null,
      brandId: body.brandId ?? null,
    });
    const db = getDb();
    const [inv] = await db
      .insert(merchantInvitations)
      .values({
        merchantAccountId: merchantId,
        phoneNumber: body.phoneNumber,
        name: body.name,
        role: body.role,
        brandId: body.brandId ?? null,
        storeId: body.storeId ?? null,
        invitedBy: identity.userId,
        expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 7),
      })
      .returning();

    await dispatchNotification({
      channel: NOTIFICATION_CHANNELS.SMS,
      templateKey: 'merchant_staff_invitation',
      recipient: body.phoneNumber,
      body: `Hi ${body.name}, you have been invited to join AllGo Merchant as ${body.role}. Use invitation token: ${inv.id}`,
      metadata: { invitationId: inv.id, merchantAccountId: merchantId },
    });

    return inv;
  }

  @Post('invitations/accept')
  async acceptInvitation(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Body(new ZodValidationPipe(acceptInvitationSchema))
    body: z.infer<typeof acceptInvitationSchema>,
  ) {
    const db = getDb();
    const [inv] = await db
      .select()
      .from(merchantInvitations)
      .where(and(eq(merchantInvitations.id, body.token), eq(merchantInvitations.status, 'pending')))
      .limit(1);

    if (!inv) {
      throw new NotFoundException('Invitation not found or already used');
    }
    if (inv.expiresAt < new Date()) {
      throw new BadRequestException('Invitation has expired');
    }

    const normalizePhone = (val: string | null | undefined) => (val ?? '').replace(/\D/g, '').slice(-10);
    if (!identity.phoneNumber || normalizePhone(inv.phoneNumber) !== normalizePhone(identity.phoneNumber)) {
      throw new ForbiddenException('This invitation was issued for a different phone number');
    }

    await db.transaction(async (tx) => {
      const [claimed] = await tx
        .update(merchantInvitations)
        .set({ status: 'accepted' })
        .where(and(eq(merchantInvitations.id, inv.id), eq(merchantInvitations.status, 'pending')))
        .returning();

      if (!claimed) {
        throw new BadRequestException('Invitation has already been accepted');
      }

      await tx
        .insert(merchantMembers)
        .values({
          merchantAccountId: inv.merchantAccountId,
          userId: identity.userId,
          role: inv.role,
          brandId: inv.brandId,
          storeId: inv.storeId,
          status: 'active',
        })
        .onConflictDoUpdate({
          target: [
            merchantMembers.merchantAccountId,
            merchantMembers.userId,
            merchantMembers.storeId,
          ],
          set: { role: inv.role, status: 'active' },
        });

      await tx
        .insert(userAppAccess)
        .values({
          userId: identity.userId,
          appId: APP_IDS.MERCHANT,
          status: 'active',
          onboardingCompleted: true,
        })
        .onConflictDoUpdate({
          target: [userAppAccess.userId, userAppAccess.appId],
          set: { status: 'active', onboardingCompleted: true },
        });
    });

    return { accepted: true };
  }

  @Post(':merchantId/documents')
  async uploadDocument(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Body(new ZodValidationPipe(uploadMerchantDocumentSchema))
    body: z.infer<typeof uploadMerchantDocumentSchema>,
  ) {
    assertMerchantAccess(identity, merchantId, 'merchant:update');
    const db = getDb();
    const [doc] = await db
      .insert(merchantVerificationDocuments)
      .values({
        merchantAccountId: merchantId,
        documentType: body.documentType,
        documentNumber: body.documentNumber ?? null,
        documentUrl: body.documentUrl,
        status: 'pending',
      })
      .returning();
    return doc;
  }

  @Put('stores/:storeId/hours')
  async upsertBusinessHours(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param('storeId', ParseUUIDPipe) storeId: string,
    @Body(new ZodValidationPipe(upsertBusinessHoursSchema))
    body: z.infer<typeof upsertBusinessHoursSchema>,
  ) {
    const db = getDb();
    const [store] = await db.select().from(stores).where(eq(stores.id, storeId)).limit(1);
    if (!store) {
      throw new NotFoundException('Store not found');
    }
    assertMerchantAccess(identity, store.merchantAccountId, 'store:manage', {
      storeId: store.id,
      brandId: store.brandId,
    });

    return db.transaction(async (tx) => {
      for (const h of body.hours) {
        await tx
          .insert(businessHours)
          .values({
            storeId,
            dayOfWeek: h.dayOfWeek,
            openTime: h.openTime,
            closeTime: h.closeTime,
            isClosed: h.isClosed,
          })
          .onConflictDoUpdate({
            target: [businessHours.storeId, businessHours.dayOfWeek],
            set: {
              openTime: h.openTime,
              closeTime: h.closeTime,
              isClosed: h.isClosed,
            },
          });
      }
      return tx.select().from(businessHours).where(eq(businessHours.storeId, storeId));
    });
  }

  @Put('stores/:storeId/service-areas')
  async upsertServiceAreas(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param('storeId', ParseUUIDPipe) storeId: string,
    @Body(new ZodValidationPipe(upsertServiceAreasSchema))
    body: z.infer<typeof upsertServiceAreasSchema>,
  ) {
    const db = getDb();
    const [store] = await db.select().from(stores).where(eq(stores.id, storeId)).limit(1);
    if (!store) {
      throw new NotFoundException('Store not found');
    }
    assertMerchantAccess(identity, store.merchantAccountId, 'store:manage', {
      storeId: store.id,
      brandId: store.brandId,
    });

    return db.transaction(async (tx) => {
      await tx.delete(serviceAreas).where(eq(serviceAreas.storeId, storeId));
      return tx
        .insert(serviceAreas)
        .values(
          body.areas.map((area) => ({
            storeId,
            name: area.name,
            city: area.city,
            centerLatitude: area.centerLatitude,
            centerLongitude: area.centerLongitude,
            radiusKm: area.radiusKm,
            isActive: area.isActive,
          })),
        )
        .returning();
    });
  }

  @Post(':merchantId/content')
  async createContent(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Body(new ZodValidationPipe(createMerchantContentSchema))
    body: z.infer<typeof createMerchantContentSchema>,
  ) {
    assertMerchantAccess(identity, merchantId, 'catalog:manage');
    const db = getDb();
    const [content] = await db
      .insert(merchantContent)
      .values({
        merchantAccountId: merchantId,
        title: body.title,
        body: body.body,
        mediaUrls: body.mediaUrls,
        isPublished: body.isPublished,
      })
      .returning();
    return content;
  }

  @Patch('stores/:storeId/status')
  async toggleStoreStatus(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param('storeId', ParseUUIDPipe) storeId: string,
    @Body(new ZodValidationPipe(z.object({ isOpen: z.boolean() })))
    body: { isOpen: boolean },
  ) {
    const db = getDb();
    const [store] = await db.select().from(stores).where(eq(stores.id, storeId)).limit(1);
    if (!store) {
      throw new NotFoundException('Store not found');
    }
    assertMerchantAccess(identity, store.merchantAccountId, 'store:manage', {
      storeId: store.id,
      brandId: store.brandId,
    });

    if (body.isOpen && store.verificationStatus !== 'approved') {
      throw new ForbiddenException('Store must be approved by admin before opening for orders');
    }

    const [updated] = await db
      .update(stores)
      .set({ isOpen: body.isOpen })
      .where(eq(stores.id, storeId))
      .returning();

    this.realtime.emitToUser({
      userId: identity.userId,
      appId: APP_IDS.MERCHANT,
      eventType: 'store.status_changed',
      title: updated.isOpen ? 'Store Opened' : 'Store Closed',
      body: `${updated.name} is now ${updated.isOpen ? 'open' : 'closed'} for orders.`,
      payload: { storeId: updated.id, isOpen: updated.isOpen },
    });

    return updated;
  }
}
