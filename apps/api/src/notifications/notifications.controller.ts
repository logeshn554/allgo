import { Controller, Get, Param, Patch, Sse, UseGuards, type MessageEvent } from '@nestjs/common';
import { ApiBearerAuth, ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { and, desc, eq, getDb, inAppNotifications } from '@org/database';
import type { AuthenticatedIdentity } from '@org/types';
import { interval, map, switchMap, type Observable } from 'rxjs';
import { AuthGuard, CurrentIdentity } from '../common/auth.guard';

@ApiTags('Notifications')
@ApiBearerAuth()
@ApiCookieAuth('allgo.session_token')
@Controller('notifications')
@UseGuards(AuthGuard)
export class NotificationsController {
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
  async markAsRead(@CurrentIdentity() identity: AuthenticatedIdentity, @Param('id') id: string) {
    const db = getDb();
    const [updated] = await db
      .update(inAppNotifications)
      .set({ isRead: true })
      .where(and(eq(inAppNotifications.id, id), eq(inAppNotifications.userId, identity.userId)))
      .returning();
    return updated;
  }

  @Sse('stream')
  streamNotifications(
    @CurrentIdentity() identity: AuthenticatedIdentity,
  ): Observable<MessageEvent> {
    const db = getDb();
    return interval(5000).pipe(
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
        data: { unreadCount: items.length, items },
      })),
    );
  }
}
