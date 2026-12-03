import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { APP_IDS, MERCHANT_BUSINESS_TYPES, MERCHANT_ROLES } from '@org/constants';
import {
  brands,
  eq,
  getDb,
  homeKitchenProfiles,
  merchantAccounts,
  merchantInvitations,
  merchantMembers,
  storeLocations,
  stores,
  userAppAccess,
} from '@org/database';
import { assertMerchantAccess } from '@org/permissions';
import type { AuthenticatedIdentity } from '@org/types';
import { slugify } from '@org/utils';
import {
  createBrandSchema,
  createStoreSchema,
  inviteMerchantMemberSchema,
  merchantOnboardingSchema,
} from '@org/validation';
import { z } from 'zod';
import { AuthGuard, CurrentIdentity } from '../common/auth.guard';
import { ZodValidationPipe } from '../common/zod-validation.pipe';

@ApiTags('Merchants')
@ApiBearerAuth()
@ApiCookieAuth('allgo.session_token')
@Controller('merchants')
@UseGuards(AuthGuard)
export class MerchantsController {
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
    @Param('merchantId') merchantId: string,
  ) {
    assertMerchantAccess(identity, merchantId, 'merchant:read');
    const db = getDb();
    return db.select().from(stores).where(eq(stores.merchantAccountId, merchantId));
  }

  @Post(':merchantId/brands')
  async createBrand(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param('merchantId') merchantId: string,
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
    @Param('merchantId') merchantId: string,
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
    @Param('merchantId') merchantId: string,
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
    return inv;
  }
}
