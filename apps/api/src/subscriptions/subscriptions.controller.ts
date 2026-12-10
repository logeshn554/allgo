import { ApiBearerAuth, ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  and,
  customerSubscriptions,
  eq,
  getDb,
  merchantPlans,
  merchantPlanSubscriptions,
  subscriptionPreferences,
} from '@org/database';
import { assertMerchantAccess } from '@org/permissions';
import type { AuthenticatedIdentity } from '@org/types';
import { customerSubscribeSchema } from '@org/validation';
import { z } from 'zod';
import { AuthGuard, CurrentIdentity } from '../common/auth.guard';
import { ZodValidationPipe } from '../common/zod-validation.pipe';

const merchantPlanSubscribeSchema = z.object({
  planId: z.string().uuid(),
  billingCycle: z.enum(['monthly', 'annual']).default('monthly'),
});

@ApiTags('Subscriptions')
@Controller('subscriptions')
export class SubscriptionsController {
  @Get('plans')
  async listMerchantPlans() {
    const db = getDb();
    return db.select().from(merchantPlans).where(eq(merchantPlans.isActive, true));
  }

  @Get('customer/mine')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiCookieAuth('allgo.session_token')
  async listMySubscriptions(@CurrentIdentity() identity: AuthenticatedIdentity) {
    if (!identity.customerProfile) {
      return [];
    }
    const db = getDb();
    return db
      .select({
        id: customerSubscriptions.id,
        targetType: customerSubscriptions.targetType,
        targetId: customerSubscriptions.targetId,
        isActive: customerSubscriptions.isActive,
        createdAt: customerSubscriptions.createdAt,
        notifyNewProducts: subscriptionPreferences.notifyNewProducts,
        notifyOffers: subscriptionPreferences.notifyOffers,
        notifyAnnouncements: subscriptionPreferences.notifyAnnouncements,
      })
      .from(customerSubscriptions)
      .leftJoin(
        subscriptionPreferences,
        eq(subscriptionPreferences.subscriptionId, customerSubscriptions.id),
      )
      .where(
        and(
          eq(customerSubscriptions.customerId, identity.customerProfile.id),
          eq(customerSubscriptions.isActive, true),
        ),
      );
  }

  @Post('customer/follow')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiCookieAuth('allgo.session_token')
  async followBusiness(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Body(new ZodValidationPipe(customerSubscribeSchema))
    body: z.infer<typeof customerSubscribeSchema>,
  ) {
    if (!identity.customerProfile) {
      throw new BadRequestException('Complete customer onboarding first');
    }
    const customerId = identity.customerProfile.id;
    const db = getDb();
    return db.transaction(async (tx) => {
      const [sub] = await tx
        .insert(customerSubscriptions)
        .values({
          customerId,
          targetType: body.targetType,
          targetId: body.targetId,
          isActive: true,
        })
        .onConflictDoUpdate({
          target: [
            customerSubscriptions.customerId,
            customerSubscriptions.targetType,
            customerSubscriptions.targetId,
          ],
          set: { isActive: true },
        })
        .returning();

      await tx
        .insert(subscriptionPreferences)
        .values({
          subscriptionId: sub.id,
          notifyNewProducts: body.notifyNewProducts,
          notifyOffers: body.notifyOffers,
          notifyAnnouncements: body.notifyAnnouncements,
        })
        .onConflictDoUpdate({
          target: subscriptionPreferences.subscriptionId,
          set: {
            notifyNewProducts: body.notifyNewProducts,
            notifyOffers: body.notifyOffers,
            notifyAnnouncements: body.notifyAnnouncements,
          },
        });

      return sub;
    });
  }

  @Delete('customer/follow/:subscriptionId')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiCookieAuth('allgo.session_token')
  async unfollowBusiness(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param('subscriptionId', ParseUUIDPipe) subscriptionId: string,
  ) {
    if (!identity.customerProfile) {
      throw new BadRequestException('Customer profile required');
    }
    const db = getDb();
    const [updated] = await db
      .update(customerSubscriptions)
      .set({ isActive: false })
      .where(
        and(
          eq(customerSubscriptions.id, subscriptionId),
          eq(customerSubscriptions.customerId, identity.customerProfile.id),
        ),
      )
      .returning();

    if (!updated) {
      throw new NotFoundException('Subscription not found');
    }
    return updated;
  }

  @Post('merchant/:merchantId/subscribe')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiCookieAuth('allgo.session_token')
  async subscribeMerchantPlan(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Body(new ZodValidationPipe(merchantPlanSubscribeSchema))
    body: z.infer<typeof merchantPlanSubscribeSchema>,
  ) {
    assertMerchantAccess(identity, merchantId, 'subscriptions:manage');
    const db = getDb();
    const [plan] = await db
      .select()
      .from(merchantPlans)
      .where(eq(merchantPlans.id, body.planId))
      .limit(1);

    if (!plan || !plan.isActive) {
      throw new NotFoundException('Active merchant plan not found');
    }

    const now = new Date();
    const periodEnd = new Date(now);
    periodEnd.setMonth(periodEnd.getMonth() + (body.billingCycle === 'annual' ? 12 : 1));

    const sub = await db.transaction(async (tx) => {
      await tx
        .update(merchantPlanSubscriptions)
        .set({ status: 'superseded' })
        .where(
          and(
            eq(merchantPlanSubscriptions.merchantAccountId, merchantId),
            eq(merchantPlanSubscriptions.status, 'active'),
          ),
        );

      const [created] = await tx
        .insert(merchantPlanSubscriptions)
        .values({
          merchantAccountId: merchantId,
          planId: plan.id,
          billingCycle: body.billingCycle,
          status: 'active',
          currentPeriodStart: now,
          currentPeriodEnd: periodEnd,
        })
        .returning();
      return created;
    });

    return { subscription: sub, plan };
  }
}
