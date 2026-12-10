import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Sse,
  UseGuards,
  type MessageEvent,
} from '@nestjs/common';
import { ApiBearerAuth, ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { and, desc, eq, getDb, inAppNotifications } from '@org/database';
import type { AuthenticatedIdentity } from '@org/types';
import { interval, map, merge, switchMap, type Observable } from 'rxjs';
import { AuthGuard, CurrentIdentity } from '../common/auth.guard';
import { RealtimeService } from './realtime.service';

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
  async markAsRead(@CurrentIdentity() identity: AuthenticatedIdentity, @Param('id', ParseUUIDPipe) id: string) {
    const db = getDb();
    const [updated] = await db
      .update(inAppNotifications)
      .set({ isRead: true })
      .where(and(eq(inAppNotifications.id, id), eq(inAppNotifications.userId, identity.userId)))
      .returning();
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
    const heartbeatMs = Math.max(3000, Number(process.env.REALTIME_HEARTBEAT_MS || 15000));

    const instant$ = this.realtime.streamForUser(identity.userId).pipe(
      map((event) => ({
        type: event.eventType,
        data: event,
      })),
    );

    const sync$ = interval(heartbeatMs).pipe(
      switchMap(() =>
        db
          .select()
          .from(inAppNotifications)
          .where(
            and(
              eq(inAppNotifications.userId, identity.userId),
              eq(inAppNotifications.isRead, false),
            ),
          )
          .orderBy(desc(inAppNotifications.createdAt))
          .limit(10),
      ),
      map((items) => ({
        type: 'notifications.sync',
        data: { unreadCount: items.length, items },
      })),
    );

    return merge(instant$, sync$);
  }
}
