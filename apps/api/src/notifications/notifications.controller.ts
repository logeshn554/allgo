import {
  Controller,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Sse,
  UseGuards,
  type MessageEvent,
} from '@nestjs/common';
import { ApiBearerAuth, ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { and, desc, eq, getDb, inAppNotifications, sql } from '@org/database';
import type { AuthenticatedIdentity } from '@org/types';
import { EMPTY, catchError, from, interval, map, merge, type Observable } from 'rxjs';
import { AuthGuard, CurrentIdentity } from '../common/auth.guard';
import { RealtimeService } from './realtime.service';

export async function fetchUnreadNotificationSummary(db: ReturnType<typeof getDb>, userId: string) {
  const whereClause = and(
    eq(inAppNotifications.userId, userId),
    eq(inAppNotifications.isRead, false),
  );
  const [items, countRows] = await Promise.all([
    db
      .select()
      .from(inAppNotifications)
      .where(whereClause)
      .orderBy(desc(inAppNotifications.createdAt))
      .limit(10),
    db
      .select({ total: sql<number>`count(*)::int` })
      .from(inAppNotifications)
      .where(whereClause),
  ]);
  return {
    unreadCount: countRows[0]?.total ?? items.length,
    items,
  };
}

@ApiTags('Notifications')
@ApiBearerAuth()
@ApiCookieAuth('allgo.session_token')
@Controller('notifications')
@UseGuards(AuthGuard)
export class NotificationsController {
  constructor(private readonly realtime: RealtimeService) {}

  @Get()
  async listMyNotifications(@CurrentIdentity() identity: AuthenticatedIdentity) {
    const db = getDb();
    return db
      .select()
      .from(inAppNotifications)
      .where(eq(inAppNotifications.userId, identity.userId))
      .orderBy(desc(inAppNotifications.createdAt))
      .limit(50);
  }

  @Patch(':id/read')
  async markAsRead(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const db = getDb();
    const [updated] = await db
      .update(inAppNotifications)
      .set({ isRead: true })
      .where(and(eq(inAppNotifications.id, id), eq(inAppNotifications.userId, identity.userId)))
      .returning();
    if (!updated) {
      throw new NotFoundException('Notification not found');
    }
    return updated;
  }

  @Patch('read-all')
  async markAllAsRead(@CurrentIdentity() identity: AuthenticatedIdentity) {
    const db = getDb();
    const updated = await db
      .update(inAppNotifications)
      .set({ isRead: true })
      .where(
        and(eq(inAppNotifications.userId, identity.userId), eq(inAppNotifications.isRead, false)),
      )
      .returning({ id: inAppNotifications.id });
    return { updatedCount: updated.length };
  }

  @Sse('stream')
  streamNotifications(
    @CurrentIdentity() identity: AuthenticatedIdentity,
  ): Observable<MessageEvent> {
    const db = getDb();
    const heartbeatMs = Math.max(10_000, Number(process.env['REALTIME_HEARTBEAT_MS'] || 30_000));

    const initialSync$ = from(fetchUnreadNotificationSummary(db, identity.userId)).pipe(
      map((summary) => ({
        type: 'notifications.sync',
        data: summary,
      })),
      catchError(() => EMPTY),
    );

    const instant$ = this.realtime.streamForUser(identity.userId).pipe(
      map((event) => ({
        type: event.eventType,
        data: event,
      })),
    );

    // Lightweight zero-DB keepalive ping prevents proxy idle disconnects without polling PostgreSQL
    const keepalive$ = interval(heartbeatMs).pipe(
      map(() => ({
        type: 'ping',
        data: { ts: Date.now() },
      })),
    );

    return merge(initialSync$, instant$, keepalive$);
  }
}
