import { ApiBearerAuth, ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  and,
  desc,
  deviceSecurityEvents,
  deviceSessions,
  eq,
  getDb,
  ne,
  pushDeviceTokens,
  session,
  userDevices,
} from '@org/database';
import type { AuthenticatedIdentity } from '@org/types';
import { z } from 'zod';
import { AuthGuard, CurrentIdentity } from '../common/auth.guard';
import { ZodValidationPipe } from '../common/zod-validation.pipe';

const registerPushTokenSchema = z.object({
  installationId: z.string().min(4).max(128),
  appId: z.enum(['admin', 'customer', 'merchant', 'driver']),
  platform: z.enum(['web', 'expo', 'fcm', 'apns']),
  token: z.string().min(8).max(512),
});

@ApiTags('Devices')
@ApiBearerAuth()
@ApiCookieAuth('allgo.session_token')
@Controller('devices')
@UseGuards(AuthGuard)
export class DevicesController {
  @Get('sessions')
  async listSessions(@CurrentIdentity() identity: AuthenticatedIdentity) {
    const db = getDb();
    const rows = await db
      .select({
        sessionId: session.id,
        expiresAt: session.expiresAt,
        ipAddress: session.ipAddress,
        userAgent: session.userAgent,
        createdAt: session.createdAt,
        deviceId: userDevices.id,
        deviceName: userDevices.deviceName,
        deviceType: userDevices.deviceType,
        appId: userDevices.appId,
        appVersion: userDevices.appVersion,
        isTrusted: userDevices.isTrusted,
        lastActiveAt: userDevices.lastActiveAt,
      })
      .from(session)
      .leftJoin(deviceSessions, eq(deviceSessions.sessionId, session.id))
      .leftJoin(userDevices, eq(userDevices.id, deviceSessions.deviceId))
      .where(eq(session.userId, identity.userId))
      .orderBy(desc(session.createdAt))
      .limit(100);

    return rows.map((r) => ({
      sessionId: r.sessionId,
      expiresAt: r.expiresAt,
      ipAddress: r.ipAddress,
      userAgent: r.userAgent,
      createdAt: r.createdAt,
      deviceId: r.deviceId,
      deviceName: r.deviceName,
      deviceType: r.deviceType,
      appId: r.appId,
      appVersion: r.appVersion,
      isTrusted: r.isTrusted,
      lastActiveAt: r.lastActiveAt,
      isCurrent: r.sessionId === identity.sessionId,
    }));
  }

  @Delete('sessions/:sessionId')
  async revokeSession(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param('sessionId') sessionId: string,
  ) {
    const normalizedSessionId = sessionId?.trim();
    if (!normalizedSessionId || normalizedSessionId.length > 128) {
      throw new BadRequestException('Invalid sessionId');
    }
    const db = getDb();
    const deleted = await db
      .delete(session)
      .where(and(eq(session.id, normalizedSessionId), eq(session.userId, identity.userId)))
      .returning({ id: session.id });

    if (deleted.length === 0) {
      throw new NotFoundException('Session not found');
    }

    await db.insert(deviceSecurityEvents).values({
      userId: identity.userId,
      eventType: 'session_revoked',
      metadata: JSON.stringify({ revokedSessionId: normalizedSessionId }),
    });

    return { revoked: true, sessionId: normalizedSessionId };
  }

  @Post('sessions/revoke-others')
  async revokeOtherSessions(@CurrentIdentity() identity: AuthenticatedIdentity) {
    const db = getDb();
    const deleted = await db
      .delete(session)
      .where(and(eq(session.userId, identity.userId), ne(session.id, identity.sessionId)))
      .returning({ id: session.id });

    return { revokedCount: deleted.length };
  }

  @Post('push-token')
  async registerPushToken(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Body(new ZodValidationPipe(registerPushTokenSchema))
    body: z.infer<typeof registerPushTokenSchema>,
  ) {
    const db = getDb();
    const [device] = await db
      .insert(userDevices)
      .values({
        userId: identity.userId,
        installationId: body.installationId,
        deviceName: `${body.platform} device`,
        deviceType: body.platform === 'web' ? 'web' : 'mobile',
        appId: body.appId,
      })
      .onConflictDoUpdate({
        target: [userDevices.userId, userDevices.installationId, userDevices.appId],
        set: { lastActiveAt: new Date() },
      })
      .returning();

    const [tokenRow] = await db
      .insert(pushDeviceTokens)
      .values({
        deviceId: device.id,
        userId: identity.userId,
        platform: body.platform,
        token: body.token,
        isActive: true,
      })
      .onConflictDoUpdate({
        target: pushDeviceTokens.token,
        set: { deviceId: device.id, userId: identity.userId, isActive: true },
      })
      .returning();

    return tokenRow;
  }

  @Get('security-events')
  async listSecurityEvents(@CurrentIdentity() identity: AuthenticatedIdentity) {
    const db = getDb();
    return db
      .select()
      .from(deviceSecurityEvents)
      .where(eq(deviceSecurityEvents.userId, identity.userId))
      .orderBy(desc(deviceSecurityEvents.createdAt))
      .limit(50);
  }
}
