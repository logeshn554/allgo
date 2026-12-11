import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { APP_IDS } from '@org/constants';
import {
  and,
  customerAddresses,
  customerProfiles,
  eq,
  getDb,
  isNull,
  session,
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

const updateAddressSchema = createAddressSchema.partial();

const updateCustomerProfileSchema = z.object({
  displayName: z.string().trim().min(2).max(100),
  contactEmail: z.string().trim().email().optional().or(z.literal('')),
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
            ...(body.defaultAddress
              ? {
                  defaultLatitude: body.defaultAddress.latitude,
                  defaultLongitude: body.defaultAddress.longitude,
                }
              : {}),
          },
        })
        .returning();

      let createdAddress = null;
      if (body.defaultAddress) {
        await tx
          .update(customerAddresses)
          .set({ isDefault: false })
          .where(
            and(
              eq(customerAddresses.customerId, profile.id),
              eq(customerAddresses.isDefault, true),
            ),
          );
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
      if (body.isDefault) {
        await tx
          .update(customerProfiles)
          .set({
            defaultLatitude: addr.latitude,
            defaultLongitude: addr.longitude,
          })
          .where(eq(customerProfiles.id, customerId));
      }
      return addr;
    });
  }

  @Patch('customers/addresses/:addressId')
  async updateAddress(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param('addressId', ParseUUIDPipe) addressId: string,
    @Body(new ZodValidationPipe(updateAddressSchema))
    body: z.infer<typeof updateAddressSchema>,
  ) {
    if (!identity.customerProfile) {
      throw new BadRequestException('Complete customer onboarding first');
    }
    const customerId = identity.customerProfile.id;
    const db = getDb();

    return db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(customerAddresses)
        .where(
          and(
            eq(customerAddresses.id, addressId),
            eq(customerAddresses.customerId, customerId),
            isNull(customerAddresses.deletedAt),
          ),
        )
        .limit(1);

      if (!existing) {
        throw new NotFoundException('Address not found');
      }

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

      const [updated] = await tx
        .update(customerAddresses)
        .set({
          ...(body.label !== undefined ? { label: body.label } : {}),
          ...(body.addressLine1 !== undefined ? { addressLine1: body.addressLine1 } : {}),
          ...(body.addressLine2 !== undefined ? { addressLine2: body.addressLine2 ?? null } : {}),
          ...(body.city !== undefined ? { city: body.city } : {}),
          ...(body.state !== undefined ? { state: body.state } : {}),
          ...(body.postalCode !== undefined ? { postalCode: body.postalCode } : {}),
          ...(body.latitude !== undefined ? { latitude: body.latitude } : {}),
          ...(body.longitude !== undefined ? { longitude: body.longitude } : {}),
          ...(body.isDefault !== undefined ? { isDefault: body.isDefault } : {}),
        })
        .where(eq(customerAddresses.id, existing.id))
        .returning();

      if (updated && updated.isDefault) {
        await tx
          .update(customerProfiles)
          .set({
            defaultLatitude: updated.latitude,
            defaultLongitude: updated.longitude,
          })
          .where(eq(customerProfiles.id, customerId));
      }

      return updated;
    });
  }

  @Delete('customers/addresses/:addressId')
  async deleteAddress(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param('addressId', ParseUUIDPipe) addressId: string,
  ) {
    if (!identity.customerProfile) {
      throw new BadRequestException('Complete customer onboarding first');
    }
    const db = getDb();
    const [deleted] = await db
      .update(customerAddresses)
      .set({ deletedAt: new Date(), isDefault: false })
      .where(
        and(
          eq(customerAddresses.id, addressId),
          eq(customerAddresses.customerId, identity.customerProfile.id),
          isNull(customerAddresses.deletedAt),
        ),
      )
      .returning();

    if (!deleted) {
      throw new NotFoundException('Address not found');
    }

    return { deleted: true, id: deleted.id };
  }

  @Patch('customers/profile')
  async updateProfile(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Body(new ZodValidationPipe(updateCustomerProfileSchema))
    body: z.infer<typeof updateCustomerProfileSchema>,
  ) {
    if (!identity.customerProfile) {
      throw new BadRequestException('Complete customer onboarding first');
    }
    const db = getDb();
    const [updated] = await db
      .update(customerProfiles)
      .set({
        displayName: body.displayName,
        contactEmail: body.contactEmail ? body.contactEmail : null,
      })
      .where(eq(customerProfiles.id, identity.customerProfile.id))
      .returning();

    return updated;
  }

  @Delete('customers/account')
  async deleteCustomerAccount(@CurrentIdentity() identity: AuthenticatedIdentity) {
    if (!identity.customerProfile) {
      throw new BadRequestException('Customer profile not found');
    }
    const customerId = identity.customerProfile.id;
    const db = getDb();
    const now = new Date();

    await db.transaction(async (tx) => {
      await tx
        .update(customerAddresses)
        .set({ deletedAt: now, isDefault: false })
        .where(eq(customerAddresses.customerId, customerId));

      await tx
        .update(customerProfiles)
        .set({
          displayName: 'Deleted Customer',
          contactEmail: null,
          status: 'deleted',
          deletedAt: now,
        })
        .where(eq(customerProfiles.id, customerId));

      await tx
        .update(userAppAccess)
        .set({ status: 'revoked' })
        .where(
          and(eq(userAppAccess.userId, identity.userId), eq(userAppAccess.appId, APP_IDS.CUSTOMER)),
        );

      await tx.delete(session).where(eq(session.userId, identity.userId));
    });

    return { deleted: true };
  }
}
