import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, desc, eq, ilike, inArray, or, sql } from 'drizzle-orm';
import { BillingOverviewService } from '@src/billing/billing-overview.service';
import { BillingWebhooksService } from '@src/billing/billing-webhooks.service';
import { SubscriptionsService } from '@src/billing/subscriptions.service';
import { UsageService } from '@src/billing/usage.service';
import {
  CINEMA_COLUMNS,
  type CurrentSubscription,
  type EntitlementKey,
  type Entitlements,
  type PaginatedResult,
  type PlatformAdminContext,
  type PlatformCinema,
  type PlatformCinemaSummary,
  type PlatformCinemaView,
} from '@src/common/types';
import { DbService } from '@src/db/db.service';
import {
  entitlementOverrides,
  organizations,
  plans,
  subscriptions,
} from '@src/db/schema';
import { BASIC_ENTITLEMENTS } from '@src/entitlements/entitlements.constants';
import { EntitlementsService } from '@src/entitlements/entitlements.service';
import type { CinemaSearchDto, SetLimitsDto } from './dto/platform.dto';
import { PlatformLogsService } from './platform-logs.service';
import { DEADLINE_EXTENSION_MAX_MS } from './platform.constants';

@Injectable()
export class PlatformCinemasService {
  constructor(
    private readonly db: DbService,
    private readonly entitlements: EntitlementsService,
    private readonly subscriptions: SubscriptionsService,
    private readonly overview: BillingOverviewService,
    private readonly usage: UsageService,
    private readonly billing: BillingWebhooksService,
    private readonly logs: PlatformLogsService,
  ) {}

  async list({
    search = '',
    page = 1,
    limit = 20,
  }: CinemaSearchDto): Promise<PaginatedResult<PlatformCinemaSummary>> {
    const pattern = `%${search.trim().replace(/[\\%_]/g, '\\$&')}%`;
    const isMatch = or(
      ilike(organizations.name, pattern),
      ilike(organizations.slug, pattern),
    );

    const { total, rows } = await this.db.withPlatform(async (tx) => {
      const latest = tx
        .selectDistinctOn([subscriptions.organizationId], {
          id: subscriptions.id,
          organizationId: subscriptions.organizationId,
        })
        .from(subscriptions)
        .orderBy(subscriptions.organizationId, desc(subscriptions.startedAt))
        .as('latest');

      return {
        total: await tx.$count(organizations, isMatch),
        rows: await tx
          .select({
            cinema: CINEMA_COLUMNS,
            subscription: subscriptions,
            plan: plans,
          })
          .from(organizations)
          .leftJoin(latest, eq(latest.organizationId, organizations.id))
          .leftJoin(subscriptions, eq(subscriptions.id, latest.id))
          .leftJoin(plans, eq(plans.id, subscriptions.planId))
          .where(isMatch)
          .orderBy(
            sql`coalesce(${subscriptions.status} in ('past_due', 'suspended'), false) desc`,
            asc(organizations.name),
            asc(organizations.slug),
          )
          .limit(limit)
          .offset((page - 1) * limit),
      };
    });

    const data = await Promise.all(
      rows.map(async ({ cinema, subscription, plan }) => {
        const current = subscription && plan ? { ...subscription, plan } : null;
        return {
          ...cinema,
          subscription: current && this.overview.subscriptionView(current),
          tickets: await this.usage.summary(
            cinema.id,
            await this.limitsOf(cinema.id, current),
          ),
        };
      }),
    );
    const totalPages = Math.ceil(total / limit);

    return {
      data,
      meta: {
        total,
        page,
        limit,
        totalPages,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1,
      },
    };
  }

  async get(id: string): Promise<PlatformCinema> {
    const [cinema] = await this.db.client
      .select(CINEMA_COLUMNS)
      .from(organizations)
      .where(eq(organizations.id, id));
    if (!cinema) throw new NotFoundException('Cinema not found');
    return cinema;
  }

  async view(id: string): Promise<PlatformCinemaView> {
    const [cinema] = await this.db.client
      .select({ ...CINEMA_COLUMNS, billingEmail: organizations.billingEmail })
      .from(organizations)
      .where(eq(organizations.id, id));
    if (!cinema) throw new NotFoundException('Cinema not found');

    const subscription = await this.subscriptions.getLatest(id);
    const [counts, tickets, customLimits] = await Promise.all([
      this.overview.counts(id),
      this.limitsOf(id, subscription).then((limits) =>
        this.usage.summary(id, limits),
      ),
      this.db.withTenant({ orgId: id, livemode: true }, (tx) =>
        tx
          .select({
            key: entitlementOverrides.key,
            value: entitlementOverrides.value,
            reason: entitlementOverrides.reason,
            setBy: entitlementOverrides.setBy,
            updatedAt: entitlementOverrides.updatedAt,
          })
          .from(entitlementOverrides)
          .where(eq(entitlementOverrides.organizationId, id)),
      ),
    ]);

    return {
      ...cinema,
      subscription:
        subscription && this.overview.subscriptionView(subscription),
      usage: { ...counts, tickets },
      planLimits: {
        ...BASIC_ENTITLEMENTS,
        ...(this.hasPlan(subscription) && subscription.plan.entitlements),
      },
      customLimits,
    };
  }

  /** Limits that stay the same keep their own reason. */
  async setLimits(
    id: string,
    { limits, reason }: SetLimitsDto,
    actor: PlatformAdminContext,
  ): Promise<PlatformCinemaView> {
    const cinema = await this.get(id);
    const wanted = Object.entries(limits).filter(
      ([, value]) => value !== undefined,
    ) as [EntitlementKey, boolean | number][];

    await this.db.withTenant({ orgId: id, livemode: true }, async (tx) => {
      // One change at a time, so two admins' limits can't mix.
      await tx
        .select({ id: organizations.id })
        .from(organizations)
        .where(eq(organizations.id, id))
        .for('update');
      const existing = new Map(
        (
          await tx
            .select()
            .from(entitlementOverrides)
            .where(eq(entitlementOverrides.organizationId, id))
        ).map(({ key, value }) => [key, value]),
      );
      const changed = wanted.filter(
        ([key, value]) => existing.get(key) !== value,
      );
      const kept = new Set(wanted.map(([key]) => key));
      const removed = [...existing.keys()].filter((key) => !kept.has(key));
      if (!changed.length && !removed.length) return;

      if (removed.length) {
        await tx
          .delete(entitlementOverrides)
          .where(
            and(
              eq(entitlementOverrides.organizationId, id),
              inArray(entitlementOverrides.key, removed),
            ),
          );
      }
      for (const [key, value] of changed) {
        const set = { value, reason, setBy: actor.email };
        await tx
          .insert(entitlementOverrides)
          .values({ organizationId: id, key, ...set })
          .onConflictDoUpdate({
            target: [
              entitlementOverrides.organizationId,
              entitlementOverrides.key,
            ],
            set: { ...set, updatedAt: new Date() },
          });
      }
      await this.logs.record(tx, {
        action: 'cinema.limits_changed',
        actorEmail: actor.email,
        target: cinema.name,
        details: { reason },
      });
    });
    await this.entitlements.clear(id);

    return this.view(id);
  }

  async extendPaymentDeadline(
    id: string,
    until: Date,
    actor: PlatformAdminContext,
  ): Promise<PlatformCinemaView> {
    const wait = until.getTime() - Date.now();
    if (wait <= 0 || wait > DEADLINE_EXTENSION_MAX_MS) {
      throw new BadRequestException('Choose a time in the next 30 days');
    }
    const cinema = await this.get(id);

    await this.billing.extendPaymentDeadline(id, until, (tx, before) =>
      this.logs.record(tx, {
        action: 'cinema.payment_deadline_extended',
        actorEmail: actor.email,
        target: cinema.name,
        details: {
          from: before.graceEndsAt?.toISOString() ?? null,
          to: until.toISOString(),
        },
      }),
    );
    return this.view(id);
  }

  /** A suspended plan still counts: paying turns it back on. */
  private hasPlan(
    subscription: CurrentSubscription | null,
  ): subscription is CurrentSubscription {
    return subscription !== null && subscription.status !== 'cancelled';
  }

  private limitsOf(
    id: string,
    subscription: CurrentSubscription | null,
  ): Promise<Entitlements> {
    return this.hasPlan(subscription)
      ? this.entitlements.forPlan(id, subscription.planId)
      : this.entitlements.getAll(id);
  }
}
