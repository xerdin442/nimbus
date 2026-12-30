import { Injectable } from '@nestjs/common';
import { and, count, eq, gt, isNull } from 'drizzle-orm';
import { DbService } from '@src/db/db.service';
import {
  apiKeys,
  invitations,
  locations,
  memberships,
  organizations,
  screens,
  webhookEndpoints,
} from '@src/db/schema';
import type { Plan } from '@src/db/schema/types';
import type { Entitlements } from '@src/common/types';
import { EntitlementsService } from '@src/entitlements/entitlements.service';
import { SubscriptionsService } from './subscriptions.service';
import { UsageService } from './usage.service';
import {
  BillingOverview,
  CurrentSubscription,
  PlanUsage,
  PlanView,
  SubscriptionView,
} from '@src/common/types';

@Injectable()
export class BillingOverviewService {
  constructor(
    private readonly db: DbService,
    private readonly entitlements: EntitlementsService,
    private readonly subscriptions: SubscriptionsService,
    private readonly usageService: UsageService,
  ) {}

  async get(orgId: string): Promise<BillingOverview> {
    const [plansOnSale, current, entitlements, customLimits, org] =
      await Promise.all([
        this.subscriptions.plansOnSale(orgId),
        this.subscriptions.getLatest(orgId),
        this.entitlements.getAll(orgId),
        this.entitlements.customLimits(orgId),
        this.db.client
          .select({ billingEmail: organizations.billingEmail })
          .from(organizations)
          .where(eq(organizations.id, orgId))
          .then(([row]) => row),
      ]);

    return {
      plans: plansOnSale.map((plan) => ({
        ...this.planView(plan),
        entitlements: { ...plan.entitlements, ...customLimits },
      })),
      subscription: current ? this.subscriptionView(current) : null,
      entitlements,
      usage: await this.usage(orgId, entitlements),
      billingEmail: org?.billingEmail ?? null,
    };
  }

  /** Resource counts used by the billing page and the downgrade pre-check. */
  async counts(orgId: string): Promise<Omit<PlanUsage, 'tickets'>> {
    return this.db.withTenant({ orgId, livemode: true }, async (tx) => {
      const [
        [locationsCount],
        [screensCount],
        [membersCount],
        [pendingInvites],
        [keys],
        [hooks],
      ] = await Promise.all([
        tx
          .select({ total: count() })
          .from(locations)
          .where(isNull(locations.archivedAt)),
        tx
          .select({ total: count() })
          .from(screens)
          .where(isNull(screens.archivedAt)),
        tx
          .select({ total: count() })
          .from(memberships)
          .where(eq(memberships.organizationId, orgId)),
        tx
          .select({ total: count() })
          .from(invitations)
          .where(
            and(
              eq(invitations.organizationId, orgId),
              isNull(invitations.acceptedAt),
              isNull(invitations.revokedAt),
              gt(invitations.expiresAt, new Date()),
            ),
          ),
        tx
          .select({ total: count() })
          .from(apiKeys)
          .where(
            and(
              eq(apiKeys.organizationId, orgId),
              eq(apiKeys.livemode, true),
              isNull(apiKeys.revokedAt),
            ),
          ),
        tx
          .select({ total: count() })
          .from(webhookEndpoints)
          .where(eq(webhookEndpoints.livemode, true)),
      ]);

      return {
        locations: locationsCount.total,
        screens: screensCount.total,
        staff: {
          members: membersCount.total,
          pendingInvites: pendingInvites.total,
        },
        liveApiKeys: keys.total,
        liveWebhookEndpoints: hooks.total,
      };
    });
  }

  private async usage(
    orgId: string,
    entitlements: Entitlements,
  ): Promise<PlanUsage> {
    const [counts, tickets] = await Promise.all([
      this.counts(orgId),
      this.usageService.summary(orgId, entitlements),
    ]);
    return { ...counts, tickets };
  }

  private planView({
    id,
    key,
    name,
    tier,
    interval,
    amount,
    currency,
    discount,
    entitlements,
  }: Plan): PlanView {
    return {
      id,
      key,
      name,
      tier,
      interval,
      amount,
      currency,
      discount,
      entitlements,
    };
  }

  /** Paystack's tokens and authorization codes stay out of the response. */
  subscriptionView(row: CurrentSubscription): SubscriptionView {
    return {
      id: row.id,
      status: row.status,
      currentPeriodStart: row.currentPeriodStart,
      currentPeriodEnd: row.currentPeriodEnd,
      nextPaymentDate: row.nextPaymentDate,
      graceEndsAt: row.graceEndsAt,
      startedAt: row.startedAt,
      cancelAtPeriodEnd: row.cancelAtPeriodEnd,
      pendingPlanId: row.pendingPlanId,
      plan: this.planView(row.plan),
      isDiscontinued: !row.plan.isActive,
    };
  }
}
