import { Inject, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, inArray, isNull, or } from 'drizzle-orm';
import type { RedisClientType } from 'redis';
import { DbService } from '@src/db/db.service';
import { plans, subscriptions } from '@src/db/schema';
import type { Plan } from '@src/db/schema/types';
import { REDIS_CLIENT } from '@src/common/cache';
import {
  ACTIVE_SUBSCRIPTION_STATUSES,
  ActiveSubscriptionStatus,
  CurrentSubscription,
} from '@src/common/types';

@Injectable()
export class SubscriptionsService {
  constructor(
    private readonly db: DbService,
    @Inject(REDIS_CLIENT) private readonly redis: RedisClientType,
  ) {}

  async canUseLive(orgId: string): Promise<boolean> {
    const cacheKey = this.cacheKey(orgId);
    const cached = await this.redis.get(cacheKey);
    if (cached !== null) {
      return cached === '1';
    }

    const subscription = await this.getCurrent(orgId);
    const allowed =
      subscription !== null &&
      ACTIVE_SUBSCRIPTION_STATUSES.includes(
        subscription.status as ActiveSubscriptionStatus,
      );
    await this.redis.set(cacheKey, allowed ? '1' : '0', {
      expiration: { type: 'EX', value: 60 },
    });

    return allowed;
  }

  async getCurrent(orgId: string): Promise<CurrentSubscription | null> {
    return this.getLatest(orgId, true);
  }

  /** The newest subscription in any state, so billing can show suspended/cancelled history. */
  async getLatest(
    orgId: string,
    activeOnly = false,
  ): Promise<CurrentSubscription | null> {
    return this.db.withTenant({ orgId, livemode: true }, async (tx) => {
      const [row] = await tx
        .select({ subscription: subscriptions, plan: plans })
        .from(subscriptions)
        .innerJoin(plans, eq(plans.id, subscriptions.planId))
        .where(
          and(
            eq(subscriptions.organizationId, orgId),
            activeOnly
              ? inArray(subscriptions.status, ACTIVE_SUBSCRIPTION_STATUSES)
              : undefined,
          ),
        )
        .orderBy(desc(subscriptions.startedAt))
        .limit(1);

      return row ? { ...row.subscription, plan: row.plan } : null;
    });
  }

  /** The plans a cinema can buy: everyone's, and its own Enterprise ones. */
  plansOnSale(orgId: string): Promise<Plan[]> {
    return this.db.client
      .select()
      .from(plans)
      .where(
        and(
          eq(plans.isPublic, true),
          eq(plans.isActive, true),
          or(isNull(plans.organizationId), eq(plans.organizationId, orgId)),
        ),
      )
      .orderBy(asc(plans.tier), asc(plans.interval));
  }

  /** The plan on sale at the same tier and interval, if there is one yet. */
  async replacementFor(
    { tier, interval }: Pick<Plan, 'tier' | 'interval'>,
    orgId: string,
  ): Promise<Plan | null> {
    const onSale = await this.plansOnSale(orgId);
    return (
      onSale.find((plan) => plan.tier === tier && plan.interval === interval) ??
      null
    );
  }

  async clear(orgId: string): Promise<void> {
    await this.redis.del(this.cacheKey(orgId));
  }

  private cacheKey(orgId: string): string {
    return `subscription:active:${orgId}`;
  }
}
