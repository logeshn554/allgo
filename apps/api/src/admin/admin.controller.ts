import { ApiBearerAuth, ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { getAuthServer } from '@org/auth';
import { APP_IDS, NOTIFICATION_CHANNELS, PLATFORM_ROLES } from '@org/constants';
import {
  adminInvitations,
  and,
  auditLogs,
  brands,
  count,
  customerProfiles,
  desc,
  eq,
  getDb,
  ilike,
  inArray,
  merchantAccounts,
  merchantMembers,
  merchantPlans,
  mobilityPartnerProfiles,
  orders,
  or,
  partnerAvailability,
  partnerPayouts,
  partnerServiceCapabilities,
  partnerVehicles,
  platformSettings,
  platformStaffProfiles,
  rideCategories,
  rideRequests,
  rideSafetyEvents,
  session,
  stores,
  user,
  userAppAccess,
} from '@org/database';
import { dispatchNotification } from '@org/notifications';
import type { AuthenticatedIdentity } from '@org/types';
import {
  acceptInvitationSchema,
  adminInviteSchema,
  paginationQuerySchema,
  processPayoutSchema,
} from '@org/validation';
import { fromNodeHeaders } from 'better-auth/node';
import type { Request as ExpressRequest } from 'express';
import { createHash, randomBytes } from 'node:crypto';
import { z } from 'zod';
import { AuthGuard, CurrentIdentity, RequirePlatformPermission } from '../common/auth.guard';
import { ZodValidationPipe } from '../common/zod-validation.pipe';

const verifyEntitySchema = z.object({
  status: z.enum(['approved', 'rejected', 'suspended']),
  reason: z.string().max(500).optional(),
});

const suspendUserSchema = z.object({
  banned: z.boolean(),
  reason: z.string().max(500).optional(),
  banExpiresInSeconds: z.number().int().positive().nullable().optional(),
});

const PLATFORM_ROLE_SET = new Set<string>(Object.values(PLATFORM_ROLES));

const createUserSchema = z.object({
  name: z.string().min(2).max(120),
  email: z.string().email(),
  password: z.string().min(8).max(128),
  phoneNumber: z.string().min(8).max(24).optional(),
  role: z.string().min(2).max(60).default('customer'),
  department: z.string().max(80).optional(),
});

const updateUserSchema = z.object({
  name: z.string().min(2).max(120).optional(),
  email: z.string().email().optional(),
  phoneNumber: z.string().min(8).max(24).nullable().optional(),
  role: z.string().min(2).max(60).optional(),
  emailVerified: z.boolean().optional(),
  phoneNumberVerified: z.boolean().optional(),
  department: z.string().max(80).nullable().optional(),
  staffStatus: z.enum(['active', 'inactive', 'suspended']).optional(),
});

const setUserPasswordSchema = z.object({
  newPassword: z.string().min(8).max(128),
});

const upsertSettingSchema = z.object({
  category: z.string().min(2).max(60),
  value: z.record(z.string(), z.unknown()),
});

const updateSafetyEventSchema = z.object({
  status: z.enum(['open', 'acknowledged', 'resolved', 'false_alarm']),
  notes: z.string().trim().max(500).optional(),
});

const PAYOUT_ALLOWED_FROM: Record<'processing' | 'paid' | 'failed', string[]> = {
  processing: ['pending'],
  paid: ['pending', 'processing'],
  failed: ['pending', 'processing'],
};

@ApiTags('Admin')
@ApiBearerAuth()
@ApiCookieAuth('allgo.session_token')
@Controller('admin')
@UseGuards(AuthGuard)
export class AdminController {
  private isSuperAdmin(identity: AuthenticatedIdentity): boolean {
    return (
      identity.platformStaff?.role === PLATFORM_ROLES.SUPER_ADMIN ||
      identity.role === PLATFORM_ROLES.SUPER_ADMIN
    );
  }

  @Get('dashboard')
  @RequirePlatformPermission('admin:dashboard:read')
  async getDashboard() {
    const db = getDb();
    const [
      usersCount,
      customersCount,
      merchantsCount,
      brandsCount,
      storesCount,
      partnersCount,
      ordersCount,
      ridesCount,
    ] = await Promise.all([
      db.select({ value: count() }).from(user),
      db.select({ value: count() }).from(customerProfiles),
      db.select({ value: count() }).from(merchantAccounts),
      db.select({ value: count() }).from(brands),
      db.select({ value: count() }).from(stores),
      db.select({ value: count() }).from(mobilityPartnerProfiles),
      db.select({ value: count() }).from(orders),
      db.select({ value: count() }).from(rideRequests),
    ]);

    return {
      totalUsers: usersCount[0]?.value ?? 0,
      totalCustomers: customersCount[0]?.value ?? 0,
      totalMerchants: merchantsCount[0]?.value ?? 0,
      totalBrands: brandsCount[0]?.value ?? 0,
      totalStores: storesCount[0]?.value ?? 0,
      totalMobilityPartners: partnersCount[0]?.value ?? 0,
      totalOrders: ordersCount[0]?.value ?? 0,
      totalRides: ridesCount[0]?.value ?? 0,
    };
  }

  @Get('users')
  @RequirePlatformPermission('users:read')
  async listUsers(
    @Query(new ZodValidationPipe(paginationQuerySchema))
    query: z.infer<typeof paginationQuerySchema>,
  ) {
    const db = getDb();
    const offset = (query.page - 1) * query.limit;
    const whereClause = query.search
      ? or(
          ilike(user.name, `%${query.search}%`),
          ilike(user.email, `%${query.search}%`),
          ilike(user.phoneNumber, `%${query.search}%`),
        )
      : undefined;

    return db
      .select({
        id: user.id,
        name: user.name,
        email: user.email,
        emailVerified: user.emailVerified,
        phoneNumber: user.phoneNumber,
        phoneNumberVerified: user.phoneNumberVerified,
        role: user.role,
        banned: user.banned,
        banReason: user.banReason,
        banExpires: user.banExpires,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
      })
      .from(user)
      .where(whereClause)
      .orderBy(desc(user.createdAt))
      .limit(query.limit)
      .offset(offset);
  }

  @Post('users')
  @RequirePlatformPermission('users:invite_admin')
  async createUser(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Body(new ZodValidationPipe(createUserSchema))
    body: z.infer<typeof createUserSchema>,
  ) {
    if (body.role === PLATFORM_ROLES.SUPER_ADMIN && !this.isSuperAdmin(identity)) {
      throw new ForbiddenException('Only a super_admin can create a super_admin account');
    }

    const db = getDb();
    const auth = getAuthServer();

    const created = await auth.api.createUser({
      body: {
        name: body.name.trim(),
        email: body.email.trim().toLowerCase(),
        password: body.password,
        role: body.role as never,
        ...(body.phoneNumber ? { data: { phoneNumber: body.phoneNumber.trim() } } : {}),
      },
    });

    if (!created?.user) {
      throw new BadRequestException('Unable to create user');
    }

    if (PLATFORM_ROLE_SET.has(body.role)) {
      await db
        .insert(platformStaffProfiles)
        .values({
          userId: created.user.id,
          role: body.role,
          department: body.department?.trim() || null,
          status: 'active',
          invitedBy: identity.userId,
        })
        .onConflictDoUpdate({
          target: platformStaffProfiles.userId,
          set: {
            role: body.role,
            department: body.department?.trim() || null,
            status: 'active',
          },
        });
    }

    await db.insert(auditLogs).values({
      actorUserId: identity.userId,
      action: 'user.created',
      resourceType: 'user',
      resourceId: created.user.id,
      metadata: { role: body.role },
    });

    return created.user;
  }

  @Get('users/:userId')
  @RequirePlatformPermission('users:read')
  async getUserDetails(@Param('userId') userId: string) {
    const db = getDb();
    const [foundUser] = await db
      .select({
        id: user.id,
        name: user.name,
        email: user.email,
        emailVerified: user.emailVerified,
        image: user.image,
        phoneNumber: user.phoneNumber,
        phoneNumberVerified: user.phoneNumberVerified,
        role: user.role,
        banned: user.banned,
        banReason: user.banReason,
        banExpires: user.banExpires,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
      })
      .from(user)
      .where(eq(user.id, userId))
      .limit(1);

    if (!foundUser) {
      throw new NotFoundException('User not found');
    }

    const [
      [staffProfile],
      [customerProfile],
      merchantMemberships,
      [mobilityPartner],
      sessions,
      recentAuditLogs,
    ] = await Promise.all([
      db
        .select()
        .from(platformStaffProfiles)
        .where(eq(platformStaffProfiles.userId, userId))
        .limit(1),
      db.select().from(customerProfiles).where(eq(customerProfiles.userId, userId)).limit(1),
      db
        .select({
          id: merchantMembers.id,
          role: merchantMembers.role,
          merchantAccountId: merchantMembers.merchantAccountId,
          businessName: merchantAccounts.businessName,
          businessType: merchantAccounts.businessType,
          verificationStatus: merchantAccounts.verificationStatus,
        })
        .from(merchantMembers)
        .innerJoin(merchantAccounts, eq(merchantMembers.merchantAccountId, merchantAccounts.id))
        .where(eq(merchantMembers.userId, userId)),
      db
        .select()
        .from(mobilityPartnerProfiles)
        .where(eq(mobilityPartnerProfiles.userId, userId))
        .limit(1),
      db
        .select({
          id: session.id,
          expiresAt: session.expiresAt,
          ipAddress: session.ipAddress,
          userAgent: session.userAgent,
          createdAt: session.createdAt,
        })
        .from(session)
        .where(eq(session.userId, userId))
        .orderBy(desc(session.createdAt)),
      db
        .select()
        .from(auditLogs)
        .where(eq(auditLogs.resourceId, userId))
        .orderBy(desc(auditLogs.createdAt))
        .limit(20),
    ]);

    return {
      user: foundUser,
      platformStaff: staffProfile ?? null,
      customerProfile: customerProfile ?? null,
      merchantMemberships,
      mobilityPartner: mobilityPartner ?? null,
      sessions,
      auditLogs: recentAuditLogs,
    };
  }

  @Patch('users/:userId')
  @RequirePlatformPermission('users:suspend')
  async updateUser(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param('userId') userId: string,
    @Body(new ZodValidationPipe(updateUserSchema))
    body: z.infer<typeof updateUserSchema>,
  ) {
    const db = getDb();
    const [existing] = await db.select().from(user).where(eq(user.id, userId)).limit(1);
    if (!existing) {
      throw new NotFoundException('User not found');
    }

    if (existing.role === PLATFORM_ROLES.SUPER_ADMIN && !this.isSuperAdmin(identity)) {
      throw new ForbiddenException('Only a super_admin can modify a super_admin account');
    }

    if (body.role !== undefined && body.role !== existing.role) {
      if (userId === identity.userId) {
        throw new ForbiddenException('You cannot change your own role');
      }
      if (
        (PLATFORM_ROLE_SET.has(body.role) || PLATFORM_ROLE_SET.has(existing.role ?? '')) &&
        !this.isSuperAdmin(identity)
      ) {
        throw new ForbiddenException('Only a super_admin can assign or change platform staff roles');
      }
    }

    const nextValues: Partial<typeof user.$inferInsert> = {};
    if (body.name !== undefined) nextValues.name = body.name.trim();
    if (body.email !== undefined) nextValues.email = body.email.trim().toLowerCase();
    if (body.phoneNumber !== undefined) {
      nextValues.phoneNumber = body.phoneNumber ? body.phoneNumber.trim() : null;
    }
    if (body.role !== undefined) nextValues.role = body.role;
    if (body.emailVerified !== undefined) nextValues.emailVerified = body.emailVerified;
    if (body.phoneNumberVerified !== undefined) {
      nextValues.phoneNumberVerified = body.phoneNumberVerified;
    }

    const [updated] =
      Object.keys(nextValues).length > 0
        ? await db.update(user).set(nextValues).where(eq(user.id, userId)).returning()
        : [existing];

    const effectiveRole = body.role ?? existing.role ?? 'customer';
    if (PLATFORM_ROLE_SET.has(effectiveRole)) {
      await db
        .insert(platformStaffProfiles)
        .values({
          userId,
          role: effectiveRole,
          department: body.department ?? null,
          status: body.staffStatus ?? 'active',
          invitedBy: identity.userId,
        })
        .onConflictDoUpdate({
          target: platformStaffProfiles.userId,
          set: {
            role: effectiveRole,
            ...(body.department !== undefined ? { department: body.department } : {}),
            ...(body.staffStatus !== undefined ? { status: body.staffStatus } : {}),
          },
        });
    } else if (body.role !== undefined) {
      await db
        .update(platformStaffProfiles)
        .set({ status: 'inactive' })
        .where(eq(platformStaffProfiles.userId, userId));
    }

    await db.insert(auditLogs).values({
      actorUserId: identity.userId,
      action: 'user.updated',
      resourceType: 'user',
      resourceId: userId,
      metadata: { fields: Object.keys(body) },
    });

    return updated;
  }

  @Post('users/:userId/password')
  @RequirePlatformPermission('users:suspend')
  async setUserPassword(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Req() req: ExpressRequest,
    @Param('userId') userId: string,
    @Body(new ZodValidationPipe(setUserPasswordSchema))
    body: z.infer<typeof setUserPasswordSchema>,
  ) {
    const db = getDb();
    const [existing] = await db.select().from(user).where(eq(user.id, userId)).limit(1);
    if (!existing) {
      throw new NotFoundException('User not found');
    }
    if (existing.role === PLATFORM_ROLES.SUPER_ADMIN && !this.isSuperAdmin(identity)) {
      throw new ForbiddenException('Only a super_admin can reset a super_admin password');
    }

    const auth = getAuthServer();
    await auth.api.setUserPassword({
      body: {
        userId,
        newPassword: body.newPassword,
      },
      headers: fromNodeHeaders(req.headers),
    });

    await db.insert(auditLogs).values({
      actorUserId: identity.userId,
      action: 'user.password_reset',
      resourceType: 'user',
      resourceId: userId,
    });

    return { updated: true };
  }

  @Delete('users/:userId/sessions')
  @RequirePlatformPermission('users:sessions:revoke')
  async revokeAllUserSessions(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param('userId') userId: string,
  ) {
    const db = getDb();
    const deleted = await db
      .delete(session)
      .where(eq(session.userId, userId))
      .returning({ id: session.id });

    await db.insert(auditLogs).values({
      actorUserId: identity.userId,
      action: 'admin.all_sessions_revoked',
      resourceType: 'user',
      resourceId: userId,
      metadata: { count: deleted.length },
    });

    return { revokedCount: deleted.length };
  }

  @Patch('users/:userId/status')
  @RequirePlatformPermission('users:suspend')
  async updateUserStatus(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param('userId') userId: string,
    @Body(new ZodValidationPipe(suspendUserSchema))
    body: z.infer<typeof suspendUserSchema>,
  ) {
    if (body.banned && userId === identity.userId) {
      throw new BadRequestException('You cannot suspend your own active admin account');
    }

    const db = getDb();
    const [existing] = await db.select().from(user).where(eq(user.id, userId)).limit(1);
    if (!existing) {
      throw new NotFoundException('User not found');
    }
    if (existing.role === PLATFORM_ROLES.SUPER_ADMIN && !this.isSuperAdmin(identity)) {
      throw new ForbiddenException(
        'Only a super_admin can suspend or reactivate a super_admin account',
      );
    }

    const banExpires =
      body.banned && body.banExpiresInSeconds
        ? new Date(Date.now() + body.banExpiresInSeconds * 1000)
        : null;

    const [updated] = await db
      .update(user)
      .set({
        banned: body.banned,
        banReason: body.banned ? body.reason?.trim() || 'Suspended by admin' : null,
        banExpires,
      })
      .where(eq(user.id, userId))
      .returning();

    if (!updated) {
      throw new NotFoundException('User not found');
    }

    if (body.banned) {
      await db.delete(session).where(eq(session.userId, userId));
    }

    await db.insert(auditLogs).values({
      actorUserId: identity.userId,
      action: body.banned ? 'user.suspended' : 'user.reactivated',
      resourceType: 'user',
      resourceId: userId,
      metadata: {
        reason: body.reason,
        banExpires: banExpires ? banExpires.toISOString() : null,
      },
    });

    return updated;
  }

  @Delete('users/:userId')
  @RequirePlatformPermission('users:suspend')
  async removeUser(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Req() req: ExpressRequest,
    @Param('userId') userId: string,
  ) {
    if (userId === identity.userId) {
      throw new BadRequestException('You cannot delete your own active admin account');
    }

    const db = getDb();
    const [existing] = await db.select().from(user).where(eq(user.id, userId)).limit(1);
    if (!existing) {
      throw new NotFoundException('User not found');
    }
    if (existing.role === PLATFORM_ROLES.SUPER_ADMIN && !this.isSuperAdmin(identity)) {
      throw new ForbiddenException('Only a super_admin can delete a super_admin account');
    }

    const auth = getAuthServer();
    await auth.api.removeUser({
      body: { userId },
      headers: fromNodeHeaders(req.headers),
    });

    await db.insert(auditLogs).values({
      actorUserId: identity.userId,
      action: 'user.deleted',
      resourceType: 'user',
      resourceId: userId,
    });

    return { deleted: true };
  }

  @Get('users/:userId/sessions')
  @RequirePlatformPermission('users:read')
  async listUserSessions(@Param('userId') userId: string) {
    const db = getDb();
    return db
      .select()
      .from(session)
      .where(eq(session.userId, userId))
      .orderBy(desc(session.createdAt))
      .limit(100);
  }

  @Delete('users/:userId/sessions/:sessionId')
  @RequirePlatformPermission('users:sessions:revoke')
  async revokeUserSession(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param('userId') userId: string,
    @Param('sessionId') sessionId: string,
  ) {
    const db = getDb();
    const deleted = await db
      .delete(session)
      .where(and(eq(session.userId, userId), eq(session.id, sessionId)))
      .returning({ id: session.id });

    await db.insert(auditLogs).values({
      actorUserId: identity.userId,
      action: 'admin.session_revoked',
      resourceType: 'session',
      resourceId: sessionId,
      metadata: { targetUserId: userId },
    });

    return { revoked: deleted.length > 0 };
  }

  @Post('invitations')
  @RequirePlatformPermission('users:invite_admin')
  async inviteAdmin(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Body(new ZodValidationPipe(adminInviteSchema))
    body: z.infer<typeof adminInviteSchema>,
  ) {
    if (body.role === PLATFORM_ROLES.SUPER_ADMIN && !this.isSuperAdmin(identity)) {
      throw new ForbiddenException('Only a super_admin can invite a super_admin');
    }

    const db = getDb();
    const rawToken = randomBytes(24).toString('hex');
    const tokenHash = createHash('sha256').update(rawToken).digest('hex');

    const [invitation] = await db
      .insert(adminInvitations)
      .values({
        email: body.email.toLowerCase(),
        name: body.name,
        phoneNumber: body.phoneNumber ?? null,
        role: body.role,
        department: body.department ?? null,
        tokenHash,
        invitedBy: identity.userId,
        expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 48),
      })
      .returning();

    await db.insert(auditLogs).values({
      actorUserId: identity.userId,
      action: 'admin.invited',
      resourceType: 'admin_invitation',
      resourceId: invitation.id,
      metadata: { role: body.role },
    });

    await dispatchNotification({
      channel: NOTIFICATION_CHANNELS.EMAIL,
      templateKey: 'admin_invitation',
      recipient: body.email.toLowerCase(),
      title: 'AllGo Admin Invitation',
      body: `Hi ${body.name}, you have been invited to join AllGo Admin as ${body.role}. Use invitation token: ${rawToken}`,
      metadata: { invitationId: invitation.id, role: body.role },
    });

    if (body.phoneNumber) {
      await dispatchNotification({
        channel: NOTIFICATION_CHANNELS.SMS,
        templateKey: 'admin_invitation',
        recipient: body.phoneNumber,
        body: `Hi ${body.name}, you have been invited to AllGo Admin (${body.role}). Token: ${rawToken}`,
        metadata: { invitationId: invitation.id },
      });
    }

    return { invitationId: invitation.id, expiresAt: invitation.expiresAt };
  }

  @Post('invitations/accept')
  async acceptInvitation(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Body(new ZodValidationPipe(acceptInvitationSchema))
    body: z.infer<typeof acceptInvitationSchema>,
  ) {
    const db = getDb();
    const tokenHash = createHash('sha256').update(body.token).digest('hex');

    const [inv] = await db
      .select()
      .from(adminInvitations)
      .where(and(eq(adminInvitations.tokenHash, tokenHash), eq(adminInvitations.status, 'pending')))
      .limit(1);

    if (!inv) {
      throw new NotFoundException('Invitation not found or already used');
    }
    if (inv.expiresAt < new Date()) {
      throw new BadRequestException('Invitation has expired');
    }

    const emailMatches = Boolean(
      identity.email &&
        !identity.isPlaceholderEmail &&
        identity.email.trim().toLowerCase() === inv.email.trim().toLowerCase(),
    );
    const phoneMatches = Boolean(
      inv.phoneNumber &&
        identity.phoneNumber &&
        identity.phoneNumber.trim() === inv.phoneNumber.trim(),
    );
    if (!emailMatches && !phoneMatches) {
      throw new ForbiddenException(
        'This invitation was issued for a different email or phone number',
      );
    }

    await db.transaction(async (tx) => {
      const [claimed] = await tx
        .update(adminInvitations)
        .set({ status: 'accepted', acceptedAt: new Date() })
        .where(and(eq(adminInvitations.id, inv.id), eq(adminInvitations.status, 'pending')))
        .returning({ id: adminInvitations.id });

      if (!claimed) {
        throw new BadRequestException('Invitation has already been used');
      }

      await tx.update(user).set({ role: inv.role }).where(eq(user.id, identity.userId));

      await tx
        .insert(platformStaffProfiles)
        .values({
          userId: identity.userId,
          role: inv.role,
          department: inv.department,
          status: 'active',
        })
        .onConflictDoUpdate({
          target: platformStaffProfiles.userId,
          set: { role: inv.role, department: inv.department, status: 'active' },
        });

      await tx
        .insert(userAppAccess)
        .values({
          userId: identity.userId,
          appId: APP_IDS.ADMIN,
          status: 'active',
          onboardingCompleted: true,
        })
        .onConflictDoUpdate({
          target: [userAppAccess.userId, userAppAccess.appId],
          set: { status: 'active', onboardingCompleted: true },
        });

      await tx.insert(auditLogs).values({
        actorUserId: identity.userId,
        action: 'admin.invitation_accepted',
        resourceType: 'admin_invitation',
        resourceId: inv.id,
        metadata: { role: inv.role },
      });
    });

    return { accepted: true };
  }

  @Get('merchants')
  @RequirePlatformPermission('merchants:read')
  async listMerchants() {
    const db = getDb();
    return db.select().from(merchantAccounts).orderBy(desc(merchantAccounts.createdAt)).limit(100);
  }

  @Patch('merchants/:merchantId/verify')
  @RequirePlatformPermission('merchants:verify')
  async verifyMerchant(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Body(new ZodValidationPipe(verifyEntitySchema))
    body: z.infer<typeof verifyEntitySchema>,
  ) {
    const db = getDb();
    return db.transaction(async (tx) => {
      const [updated] = await tx
        .update(merchantAccounts)
        .set({
          verificationStatus: body.status,
          status: body.status === 'suspended' ? 'suspended' : 'active',
          verifiedBy: identity.userId,
          verifiedAt: new Date(),
          rejectionReason: body.status === 'approved' ? null : (body.reason ?? null),
        })
        .where(eq(merchantAccounts.id, merchantId))
        .returning();

      if (!updated) {
        throw new NotFoundException('Merchant not found');
      }

      // Make stores discoverable upon approval; close and hide stores on reject/suspend
      await tx
        .update(stores)
        .set({
          verificationStatus: body.status,
          isDiscoverable: body.status === 'approved',
          ...(body.status !== 'approved' ? { isOpen: false } : {}),
        })
        .where(eq(stores.merchantAccountId, merchantId));

      await tx.insert(auditLogs).values({
        actorUserId: identity.userId,
        action: `merchant.${body.status}`,
        resourceType: 'merchant_account',
        resourceId: merchantId,
        metadata: { reason: body.reason ?? null },
      });

      return updated;
    });
  }

  @Get('partners')
  @RequirePlatformPermission('partners:read')
  async listPartners() {
    const db = getDb();
    return db
      .select()
      .from(mobilityPartnerProfiles)
      .orderBy(desc(mobilityPartnerProfiles.createdAt))
      .limit(100);
  }

  @Patch('partners/:partnerId/verify')
  @RequirePlatformPermission('partners:verify')
  async verifyPartner(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param('partnerId', ParseUUIDPipe) partnerId: string,
    @Body(new ZodValidationPipe(verifyEntitySchema))
    body: z.infer<typeof verifyEntitySchema>,
  ) {
    const db = getDb();
    return db.transaction(async (tx) => {
      const [updated] = await tx
        .update(mobilityPartnerProfiles)
        .set({
          verificationStatus: body.status,
          status: body.status === 'suspended' ? 'suspended' : 'active',
          verifiedBy: identity.userId,
          verifiedAt: new Date(),
        })
        .where(eq(mobilityPartnerProfiles.id, partnerId))
        .returning();

      if (!updated) {
        throw new NotFoundException('Partner not found');
      }

      if (body.status === 'approved') {
        await tx
          .update(partnerServiceCapabilities)
          .set({ isApproved: true })
          .where(eq(partnerServiceCapabilities.partnerId, partnerId));

        await tx
          .update(partnerVehicles)
          .set({ verificationStatus: 'approved' })
          .where(eq(partnerVehicles.partnerId, partnerId));
      } else {
        await tx
          .update(partnerServiceCapabilities)
          .set({ isApproved: false })
          .where(eq(partnerServiceCapabilities.partnerId, partnerId));

        await tx
          .update(partnerAvailability)
          .set({ isOnline: false, activeCapability: null })
          .where(eq(partnerAvailability.partnerId, partnerId));
      }

      await tx.insert(auditLogs).values({
        actorUserId: identity.userId,
        action: `partner.${body.status}`,
        resourceType: 'mobility_partner',
        resourceId: partnerId,
        metadata: { reason: body.reason ?? null },
      });

      return updated;
    });
  }

  @Get('orders')
  @RequirePlatformPermission('orders:read')
  async listAllOrders() {
    const db = getDb();
    return db.select().from(orders).orderBy(desc(orders.createdAt)).limit(100);
  }

  @Get('rides')
  @RequirePlatformPermission('rides:read')
  async listAllRides() {
    const db = getDb();
    return db.select().from(rideRequests).orderBy(desc(rideRequests.createdAt)).limit(100);
  }

  @Get('subscriptions/plans')
  @RequirePlatformPermission('subscriptions:read')
  async listPlans() {
    const db = getDb();
    return db.select().from(merchantPlans);
  }

  @Get('settings')
  @RequirePlatformPermission('settings:read')
  async listSettings() {
    const db = getDb();
    const [settings, categories] = await Promise.all([
      db.select().from(platformSettings),
      db.select().from(rideCategories),
    ]);
    return { settings, rideCategories: categories };
  }

  @Put('settings/:key')
  @RequirePlatformPermission('settings:manage')
  async upsertSetting(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param('key') key: string,
    @Body(new ZodValidationPipe(upsertSettingSchema))
    body: z.infer<typeof upsertSettingSchema>,
  ) {
    const db = getDb();
    const [setting] = await db
      .insert(platformSettings)
      .values({
        key,
        category: body.category,
        value: body.value,
        updatedBy: identity.userId,
      })
      .onConflictDoUpdate({
        target: platformSettings.key,
        set: {
          category: body.category,
          value: body.value,
          updatedBy: identity.userId,
        },
      })
      .returning();

    await db.insert(auditLogs).values({
      actorUserId: identity.userId,
      action: 'platform_setting.upserted',
      resourceType: 'platform_setting',
      resourceId: key,
      metadata: { category: body.category },
    });

    return setting;
  }

  @Get('audit-logs')
  @RequirePlatformPermission('admin:dashboard:read')
  async listAuditLogs(
    @Query(new ZodValidationPipe(paginationQuerySchema))
    query: z.infer<typeof paginationQuerySchema>,
  ) {
    const db = getDb();
    const offset = (query.page - 1) * query.limit;
    return db
      .select()
      .from(auditLogs)
      .orderBy(desc(auditLogs.createdAt))
      .limit(query.limit)
      .offset(offset);
  }

  @Get('payouts')
  @RequirePlatformPermission('partners:payouts:manage')
  async listPayouts(
    @Query(new ZodValidationPipe(paginationQuerySchema))
    query: z.infer<typeof paginationQuerySchema>,
  ) {
    const db = getDb();
    const offset = (query.page - 1) * query.limit;
    return db
      .select()
      .from(partnerPayouts)
      .orderBy(desc(partnerPayouts.createdAt))
      .limit(query.limit)
      .offset(offset);
  }

  @Patch('payouts/:payoutId')
  @RequirePlatformPermission('partners:payouts:manage')
  async processPayout(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param('payoutId', ParseUUIDPipe) payoutId: string,
    @Body(new ZodValidationPipe(processPayoutSchema))
    body: z.infer<typeof processPayoutSchema>,
  ) {
    const db = getDb();
    const [existing] = await db
      .select()
      .from(partnerPayouts)
      .where(eq(partnerPayouts.id, payoutId))
      .limit(1);

    if (!existing) {
      throw new NotFoundException('Payout not found');
    }

    const allowedFrom = PAYOUT_ALLOWED_FROM[body.status];
    if (!allowedFrom.includes(existing.status)) {
      throw new BadRequestException(
        `Cannot transition payout from '${existing.status}' to '${body.status}'`,
      );
    }

    const [updated] = await db
      .update(partnerPayouts)
      .set({
        status: body.status,
        referenceNumber: body.referenceNumber ?? existing.referenceNumber ?? null,
        processedBy: identity.userId,
        processedAt: new Date(),
      })
      .where(and(eq(partnerPayouts.id, payoutId), inArray(partnerPayouts.status, allowedFrom)))
      .returning();

    if (!updated) {
      throw new BadRequestException('Payout status was already updated by another request');
    }

    await db.insert(auditLogs).values({
      actorUserId: identity.userId,
      action: 'partner_payout.processed',
      resourceType: 'partner_payout',
      resourceId: payoutId,
      metadata: {
        previousStatus: existing.status,
        status: body.status,
        referenceNumber: updated.referenceNumber,
      },
    });

    return updated;
  }

  @Get('safety-events')
  @RequirePlatformPermission('rides:read')
  async listSafetyEvents(
    @Query(new ZodValidationPipe(paginationQuerySchema))
    query: z.infer<typeof paginationQuerySchema>,
  ) {
    const db = getDb();
    const offset = (query.page - 1) * query.limit;
    return db
      .select()
      .from(rideSafetyEvents)
      .orderBy(desc(rideSafetyEvents.createdAt))
      .limit(query.limit)
      .offset(offset);
  }

  @Patch('safety-events/:eventId')
  @RequirePlatformPermission('rides:read')
  async updateSafetyEvent(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param('eventId', ParseUUIDPipe) eventId: string,
    @Body(new ZodValidationPipe(updateSafetyEventSchema))
    body: z.infer<typeof updateSafetyEventSchema>,
  ) {
    const db = getDb();
    const [updated] = await db
      .update(rideSafetyEvents)
      .set({
        status: body.status,
        ...(body.notes !== undefined ? { notes: body.notes } : {}),
      })
      .where(eq(rideSafetyEvents.id, eventId))
      .returning();

    if (!updated) {
      throw new NotFoundException('Safety event not found');
    }

    await db.insert(auditLogs).values({
      actorUserId: identity.userId,
      action: 'ride_safety_event.updated',
      resourceType: 'ride_safety_event',
      resourceId: eventId,
      metadata: { status: body.status },
    });

    return updated;
  }
}
