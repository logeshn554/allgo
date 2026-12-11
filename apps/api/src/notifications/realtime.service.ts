import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { APP_IDS } from '@org/constants';
import {
  and,
  customerProfiles,
  eq,
  getDb,
  inAppNotifications,
  merchantAccounts,
  mobilityPartnerProfiles,
  orders,
  partnerAvailability,
  pushDeviceTokens,
} from '@org/database';
import { filter, map, Observable, Subject } from 'rxjs';

export interface RealtimeEvent {
  userId: string;
  appId: string;
  eventType: string;
  title: string;
  body: string;
  payload?: Record<string, unknown>;
  createdAt: string;
}

export interface NotifyUserInput {
  userId: string;
  appId: string;
  eventType: string;
  title: string;
  body: string;
  payload?: Record<string, unknown>;
  persist?: boolean;
  sendPush?: boolean;
}

@Injectable()
export class RealtimeService implements OnModuleDestroy {
  private readonly logger = new Logger(RealtimeService.name);
  private readonly events$ = new Subject<RealtimeEvent>();

  onModuleDestroy(): void {
    this.events$.complete();
  }

  /**
   * Subscribe to real-time events targeted to a specific authenticated userId.
   */
  streamForUser(userId: string): Observable<RealtimeEvent> {
    return this.events$.asObservable().pipe(filter((event) => event.userId === userId));
  }

  /**
   * Emit an in-memory real-time event immediately without persisting a notification row
   * (ideal for high-frequency driver GPS location updates).
   */
  emitToUser(event: Omit<RealtimeEvent, 'createdAt'>): void {
    this.events$.next({
      ...event,
      createdAt: new Date().toISOString(),
    });
  }

  /**
   * Persist an in-app notification, emit it instantly on the SSE stream,
   * and dispatch an Expo/FCM push notification when configured via .env.
   */
  async notifyUser(input: NotifyUserInput): Promise<void> {
    const nowIso = new Date().toISOString();

    if (input.persist !== false) {
      try {
        const db = getDb();
        await db.insert(inAppNotifications).values({
          userId: input.userId,
          appId: input.appId,
          title: input.title,
          body: input.body,
          eventType: input.eventType,
        });
      } catch (err) {
        this.logger.warn(`Failed to persist notification for user ${input.userId}: ${String(err)}`);
      }
    }

    this.events$.next({
      userId: input.userId,
      appId: input.appId,
      eventType: input.eventType,
      title: input.title,
      body: input.body,
      payload: input.payload,
      createdAt: nowIso,
    });

    if (input.sendPush !== false) {
      void this.dispatchExternalPush(input).catch((err) => {
        this.logger.debug(`Push dispatch skipped/failed: ${String(err)}`);
      });
    }
  }

  /**
   * Notify both the Customer and Merchant associated with a single order.
   */
  async notifyOrderParties(params: {
    orderId: string;
    eventType: string;
    customerTitle?: string;
    customerBody?: string;
    merchantTitle?: string;
    merchantBody?: string;
    payload?: Record<string, unknown>;
    persist?: boolean;
  }): Promise<void> {
    try {
      const db = getDb();
      const [row] = await db
        .select({
          orderId: orders.id,
          customerUserId: customerProfiles.userId,
          merchantUserId: merchantAccounts.ownerUserId,
        })
        .from(orders)
        .innerJoin(customerProfiles, eq(orders.customerId, customerProfiles.id))
        .innerJoin(merchantAccounts, eq(orders.merchantAccountId, merchantAccounts.id))
        .where(eq(orders.id, params.orderId))
        .limit(1);

      if (!row) return;

      const tasks: Promise<void>[] = [];
      if (params.customerTitle && params.customerBody) {
        tasks.push(
          this.notifyUser({
            userId: row.customerUserId,
            appId: APP_IDS.CUSTOMER,
            eventType: params.eventType,
            title: params.customerTitle,
            body: params.customerBody,
            payload: { orderId: row.orderId, ...(params.payload ?? {}) },
            persist: params.persist,
          }),
        );
      }

      if (params.merchantTitle && params.merchantBody) {
        tasks.push(
          this.notifyUser({
            userId: row.merchantUserId,
            appId: APP_IDS.MERCHANT,
            eventType: params.eventType,
            title: params.merchantTitle,
            body: params.merchantBody,
            payload: { orderId: row.orderId, ...(params.payload ?? {}) },
            persist: params.persist,
          }),
        );
      }

      await Promise.all(tasks);
    } catch (err) {
      this.logger.warn(`notifyOrderParties failed for ${params.orderId}: ${String(err)}`);
    }
  }

  /**
   * Notify all distinct Customers and Merchants associated with a multi-store bundle.
   */
  async notifyBundleParties(params: {
    bundleId: string;
    eventType: string;
    customerTitle?: string;
    customerBody?: string;
    merchantTitle?: string;
    merchantBody?: string;
    payload?: Record<string, unknown>;
    persist?: boolean;
  }): Promise<void> {
    try {
      const db = getDb();
      const rows = await db
        .select({
          orderId: orders.id,
          customerUserId: customerProfiles.userId,
          merchantUserId: merchantAccounts.ownerUserId,
        })
        .from(orders)
        .innerJoin(customerProfiles, eq(orders.customerId, customerProfiles.id))
        .innerJoin(merchantAccounts, eq(orders.merchantAccountId, merchantAccounts.id))
        .where(eq(orders.bundleId, params.bundleId));

      const notifiedCustomers = new Set<string>();
      const notifiedMerchants = new Set<string>();
      const tasks: Promise<void>[] = [];

      for (const row of rows) {
        if (params.customerTitle && params.customerBody && !notifiedCustomers.has(row.customerUserId)) {
          notifiedCustomers.add(row.customerUserId);
          tasks.push(
            this.notifyUser({
              userId: row.customerUserId,
              appId: APP_IDS.CUSTOMER,
              eventType: params.eventType,
              title: params.customerTitle,
              body: params.customerBody,
              payload: { bundleId: params.bundleId, orderId: row.orderId, ...(params.payload ?? {}) },
              persist: params.persist,
            }),
          );
        }
        if (params.merchantTitle && params.merchantBody && !notifiedMerchants.has(row.merchantUserId)) {
          notifiedMerchants.add(row.merchantUserId);
          tasks.push(
            this.notifyUser({
              userId: row.merchantUserId,
              appId: APP_IDS.MERCHANT,
              eventType: params.eventType,
              title: params.merchantTitle,
              body: params.merchantBody,
              payload: { bundleId: params.bundleId, orderId: row.orderId, ...(params.payload ?? {}) },
              persist: params.persist,
            }),
          );
        }
      }

      await Promise.all(tasks);
    } catch (err) {
      this.logger.warn(`notifyBundleParties failed for ${params.bundleId}: ${String(err)}`);
    }
  }

  /**
   * Broadcast new delivery or ride job availability to online drivers.
   */
  async broadcastToOnlinePartners(params: {
    eventType: string;
    title: string;
    body: string;
    payload?: Record<string, unknown>;
  }): Promise<void> {
    try {
      const db = getDb();
      const onlinePartners = await db
        .select({
          userId: mobilityPartnerProfiles.userId,
        })
        .from(partnerAvailability)
        .innerJoin(
          mobilityPartnerProfiles,
          eq(partnerAvailability.partnerId, mobilityPartnerProfiles.id),
        )
        .where(
          and(
            eq(partnerAvailability.isOnline, true),
            eq(mobilityPartnerProfiles.verificationStatus, 'approved'),
            eq(mobilityPartnerProfiles.status, 'active'),
          ),
        )
        .limit(50);

      await Promise.all(
        onlinePartners.map((partner) =>
          this.notifyUser({
            userId: partner.userId,
            appId: APP_IDS.DRIVER,
            eventType: params.eventType,
            title: params.title,
            body: params.body,
            payload: params.payload,
            persist: false,
            sendPush: true,
          }),
        ),
      );
    } catch (err) {
      this.logger.warn(`broadcastToOnlinePartners failed: ${String(err)}`);
    }
  }

  /**
   * Dispatch real push notifications via Expo Push API when PUSH_PROVIDER=expo
   * and EXPO_ACCESS_TOKEN is configured in .env.
   */
  private async dispatchExternalPush(input: NotifyUserInput): Promise<void> {
    const provider = (process.env.PUSH_PROVIDER || 'console').toLowerCase();
    if (provider === 'console') return;

    const db = getDb();
    const tokens = await db
      .select({ token: pushDeviceTokens.token, platform: pushDeviceTokens.platform })
      .from(pushDeviceTokens)
      .where(
        and(eq(pushDeviceTokens.userId, input.userId), eq(pushDeviceTokens.isActive, true)),
      )
      .limit(10);

    if (tokens.length === 0) return;

    if (provider === 'expo') {
      const expoTokens = tokens
        .filter((t) => t.platform === 'expo' || t.token.startsWith('ExponentPushToken['))
        .map((t) => t.token);
      if (expoTokens.length === 0) return;

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      };
      if (process.env.EXPO_ACCESS_TOKEN) {
        headers.Authorization = `Bearer ${process.env.EXPO_ACCESS_TOKEN}`;
      }

      await fetch('https://exp.host/--/api/v2/push/send', {
        method: 'POST',
        headers,
        body: JSON.stringify(
          expoTokens.map((to) => ({
            to,
            sound: 'default',
            title: input.title,
            body: input.body,
            data: { eventType: input.eventType, ...(input.payload ?? {}) },
          })),
        ),
      });
    }
  }

  /**
   * Helper to format a RealtimeEvent stream for NestJS @Sse().
   */
  sseStreamForUser(userId: string): Observable<{ data: RealtimeEvent }> {
    return this.streamForUser(userId).pipe(map((event) => ({ data: event })));
  }
}
