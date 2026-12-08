import { BadRequestException, Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { APP_IDS } from '@org/constants';
import {
  and,
  customerAddresses,
  customerProfiles,
  eq,
  getDb,
  isNull,
  userAppAccess,
} from '@org/database';
import type { AuthenticatedIdentity } from '@org/types';
import { customerOnboardingSchema } from '@org/validation';
import { z } from 'zod';
import { AuthGuard, CurrentIdentity } from '../common/auth.guard';
import { ZodValidationPipe } from '../common/zod-validation.pipe';

const createAddressSchema = z.object({
  label: z.string().trim().min(1).max(40),
  addressLine1: z.string().trim().min(3).max(200),
  addressLine2: z.string().trim().max(200).optional(),
  city: z.string().trim().min(2).max(80),
  state: z.string().trim().min(2).max(80),
  postalCode: z.string().trim().min(3).max(20),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  isDefault: z.boolean().default(false),
});

@ApiTags('Users')
@ApiBearerAuth()
@ApiCookieAuth('allgo.session_token')
@Controller()
@UseGuards(AuthGuard)
export class UsersController {
  @Get('me')
  getMe(@CurrentIdentity() identity: AuthenticatedIdentity) {
    return identity;
  }

  @Post('customers/onboard')
  async onboardCustomer(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Body(new ZodValidationPipe(customerOnboardingSchema))
    body: z.infer<typeof customerOnboardingSchema>,
  ) {
    const db = getDb();
    return db.transaction(async (tx) => {
      const [profile] = await tx
        .insert(customerProfiles)
        .values({
          userId: identity.userId,
          displayName: body.displayName,
          contactEmail: body.contactEmail || null,
          defaultLatitude: body.defaultAddress?.latitude ?? null,
          defaultLongitude: body.defaultAddress?.longitude ?? null,
          status: 'active',
        })
        .onConflictDoUpdate({
          target: customerProfiles.userId,
          set: {
            displayName: body.displayName,
            contactEmail: body.contactEmail || null,
          },
        })
        .returning();

      let createdAddress = null;
      if (body.defaultAddress) {
        const [addr] = await tx
          .insert(customerAddresses)
          .values({
            customerId: profile.id,
            label: body.defaultAddress.label,
            addressLine1: body.defaultAddress.addressLine1,
            addressLine2: body.defaultAddress.addressLine2 ?? null,
            city: body.defaultAddress.city,
            state: body.defaultAddress.state,
            postalCode: body.defaultAddress.postalCode,
            latitude: body.defaultAddress.latitude,
            longitude: body.defaultAddress.longitude,
            isDefault: true,
          })
          .returning();
        createdAddress = addr;
      }

      await tx
        .insert(userAppAccess)
        .values({
          userId: identity.userId,
          appId: APP_IDS.CUSTOMER,
          status: 'active',
          onboardingCompleted: true,
        })
        .onConflictDoUpdate({
          target: [userAppAccess.userId, userAppAccess.appId],
          set: {
            status: 'active',
            onboardingCompleted: true,
          },
        });

      return { profile, defaultAddress: createdAddress };
    });
  }

  @Get('customers/addresses')
  async listAddresses(@CurrentIdentity() identity: AuthenticatedIdentity) {
    if (!identity.customerProfile) {
      return [];
    }
    const db = getDb();
    return db
      .select()
      .from(customerAddresses)
      .where(
        and(
          eq(customerAddresses.customerId, identity.customerProfile.id),
          isNull(customerAddresses.deletedAt),
        ),
      );
  }

  @Post('customers/addresses')
  async createAddress(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Body(new ZodValidationPipe(createAddressSchema))
    body: z.infer<typeof createAddressSchema>,
  ) {
    if (!identity.customerProfile) {
      throw new BadRequestException('Complete customer onboarding first');
    }
    const customerId = identity.customerProfile.id;
    const db = getDb();
    return db.transaction(async (tx) => {
      if (body.isDefault) {
        await tx
          .update(customerAddresses)
          .set({ isDefault: false })
          .where(
            and(
              eq(customerAddresses.customerId, customerId),
              eq(customerAddresses.isDefault, true),
            ),
          );
      }
      const [addr] = await tx
        .insert(customerAddresses)
        .values({
          customerId,
          label: body.label,
          addressLine1: body.addressLine1,
          addressLine2: body.addressLine2 ?? null,
          city: body.city,
          state: body.state,
          postalCode: body.postalCode,
          latitude: body.latitude,
          longitude: body.longitude,
          isDefault: body.isDefault,
        })
        .returning();
      return addr;
    });
  }
}
