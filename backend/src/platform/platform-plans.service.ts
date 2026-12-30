import {
  BadRequestException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, count, eq, isNull, ne, or } from 'drizzle-orm';
import { isDeepStrictEqual } from 'util';
import { DbService } from '@src/db/db.service';
import { organizations, plans, subscriptions } from '@src/db/schema';
import type {
  NewPlan,
  Plan,
  PlanInterval,
  PlatformAction,
} from '@src/db/schema/types';
import { PaystackBillingClient } from '@src/billing/paystack-billing.client';
import { PlanSyncService } from '@src/billing/plan-sync.service';
import {
  CodedException,
  isPgError,
  PG_UNIQUE_VIOLATION,
} from '@src/common/errors';
import { CINEMA_COLUMNS } from '@src/common/types';
import type {
  PlanStatus,
  PlatformAdminContext,
  PlatformCinema,
  PlatformLogDetails,
  PlatformPlanView,
  SyncedPlan,
  Transaction,
} from '@src/common/types';
import { pluralize, randomAlphanumeric } from '@src/common/util';
import { PaymentProviderError } from '@src/payments/providers/payment-provider.interface';
import type { CreatePlanDto, UpdatePlanDto } from './dto/platform-plans.dto';
import { PlatformCinemasService } from './platform-cinemas.service';
import { PlatformLogsService } from './platform-logs.service';

/** The ones cinemas can choose between on their billing page. */
const SOLD_INTERVALS = ['monthly', 'annually'] satisfies PlanInterval[];
type SoldInterval = (typeof SOLD_INTERVALS)[number];
type PaystackPlanView = SyncedPlan & { interval: SoldInterval };

const STATUS_COLUMNS: Record<
  PlanStatus,
  Pick<Plan, 'isPublic' | 'isActive'>
> = {
  on_sale: { isPublic: true, isActive: true },
  hidden: { isPublic: false, isActive: true },
  retired: { isPublic: false, isActive: false },
};

const statusOf = ({ isPublic, isActive }: Plan): PlanStatus =>
  !isActive ? 'retired' : isPublic ? 'on_sale' : 'hidden';

const statusAction = (from: PlanStatus, to: PlanStatus): PlatformAction => {
  if (to === 'on_sale') return 'plan.shown';
  if (to === 'retired') return 'plan.retired';
  return from === 'retired' ? 'plan.restored' : 'plan.hidden';
};

@Injectable()
export class PlatformPlansService {
  constructor(
    private readonly db: DbService,
    private readonly billingClient: PaystackBillingClient,
    private readonly planSync: PlanSyncService,
    private readonly logs: PlatformLogsService,
    private readonly cinemas: PlatformCinemasService,
  ) {}

  list(): Promise<PlatformPlanView[]> {
    return this.db.withPlatform(async (tx) => {
      const rows = await tx
        .select({
          plan: plans,
          cinema: CINEMA_COLUMNS,
          subscribers: count(subscriptions.id),
        })
        .from(plans)
        .leftJoin(organizations, eq(organizations.id, plans.organizationId))
        .leftJoin(subscriptions, this.isSubscribed())
        .groupBy(plans.id, organizations.id)
        .orderBy(asc(plans.tier), asc(plans.interval), asc(plans.createdAt));
      return rows.map(({ plan, cinema, subscribers }) =>
        this.view(plan, cinema, subscribers),
      );
    });
  }

  async lookup(planCode: string): Promise<PaystackPlanView> {
    const [taken] = await this.db.client
      .select({ name: plans.name })
      .from(plans)
      .where(eq(plans.planCode, planCode));
    if (taken) throw this.codeTaken(taken.name);

    return this.fromPaystack(planCode);
  }

  /** Copies the latest prices from Paystack now, instead of at the daily sync. */
  async refresh(): Promise<{
    changed: number;
    failed: { name: string; reason: string }[];
  }> {
    if (!this.billingClient.configured) throw this.keyRejected();

    const { changed, failures } = await this.planSync.run();
    if (
      failures.some(
        ({ error }) =>
          error instanceof PaymentProviderError && error.kind === 'auth',
      )
    ) {
      throw this.keyRejected();
    }
    return {
      changed,
      failed: failures.map(({ plan, error }) => ({
        name: plan.name,
        reason: error instanceof Error ? error.message : String(error),
      })),
    };
  }

  /** New plans stay hidden until someone puts them on sale. */
  async create(
    { planCode, tier, organizationId, entitlements, discount }: CreatePlanDto,
    actor: PlatformAdminContext,
  ): Promise<PlatformPlanView> {
    if (organizationId && tier !== 'enterprise') {
      throw new BadRequestException(
        'Only Enterprise plans are restricted to one cinema',
      );
    }
    const cinema = organizationId
      ? await this.cinemas.get(organizationId)
      : null;
    const remote = await this.lookup(planCode);
    if (discount) this.assertAnnual(remote.interval);

    const plan = await this.db.client.transaction(async (tx) => {
      const [created] = await tx
        .insert(plans)
        .values({
          ...remote,
          key: `${tier}_${remote.interval}_${randomAlphanumeric(6)}`,
          tier,
          organizationId,
          entitlements: { ...entitlements },
          discount: discount ?? null,
          ...STATUS_COLUMNS.hidden,
          syncedAt: new Date(),
        })
        .onConflictDoNothing({ target: plans.planCode })
        .returning();
      if (!created) throw this.codeTaken(remote.name);

      await this.logs.record(tx, {
        action: 'plan.added',
        actorEmail: actor.email,
        target: created.name,
      });
      return created;
    });
    return this.view(plan, cinema, 0);
  }

  async update(
    id: string,
    { planCode, entitlements, discount, status }: UpdatePlanDto,
    actor: PlatformAdminContext,
  ): Promise<PlatformPlanView> {
    const [before] = await this.db.client
      .select({ planCode: plans.planCode })
      .from(plans)
      .where(eq(plans.id, id));
    if (!before) throw new NotFoundException('Plan not found');
    // Paystack is asked before the plan is locked, so a slow answer holds nobody up.
    const remote =
      planCode && planCode !== before.planCode
        ? await this.lookup(planCode)
        : null;

    return this.db.withPlatform(async (tx) => {
      // The lock also holds back new subscriptions, which reference this row.
      const [plan] = await tx
        .select()
        .from(plans)
        .where(eq(plans.id, id))
        .for('update');
      if (!plan) throw new NotFoundException('Plan not found');
      const subscribers = await this.subscribers(tx, id);
      const cinema = plan.organizationId
        ? await this.cinemas.get(plan.organizationId)
        : null;

      const changes: Partial<NewPlan> = {};
      const actions: {
        action: PlatformAction;
        details?: PlatformLogDetails;
      }[] = [];

      if (remote) {
        this.assertNoSubscribers(subscribers);
        if (remote.interval !== plan.interval) {
          throw new CodedException(
            HttpStatus.CONFLICT,
            'plan_interval_mismatch',
            'This code is billed at a different interval',
            { expected: plan.interval, actual: remote.interval },
          );
        }
        Object.assign(changes, remote, { syncedAt: new Date() });
        actions.push({
          action: 'plan.code_changed',
          details: { from: plan.planCode, to: remote.planCode },
        });
      }
      if (
        entitlements &&
        !isDeepStrictEqual({ ...entitlements }, plan.entitlements)
      ) {
        this.assertNoSubscribers(subscribers);
        changes.entitlements = { ...entitlements };
        actions.push({ action: 'plan.limits_changed' });
      }
      if (discount !== undefined && discount !== plan.discount) {
        if (discount !== null) this.assertAnnual(plan.interval);
        changes.discount = discount;
        actions.push({
          action: 'plan.discount_changed',
          details: { from: plan.discount, to: discount },
        });
      }
      if (status && status !== statusOf(plan)) {
        if (status === 'on_sale') {
          await this.assertCanSell(tx, { ...plan, ...changes });
        }
        Object.assign(changes, STATUS_COLUMNS[status], {
          retiredAt: status === 'retired' ? new Date() : null,
        });
        actions.push({ action: statusAction(statusOf(plan), status) });
      }
      if (!actions.length) return this.view(plan, cinema, subscribers);

      const [updated] = await tx
        .update(plans)
        .set(changes)
        .where(eq(plans.id, id))
        .returning()
        .catch((error: unknown) => {
          // Someone else took the code or the place on sale since the checks above.
          if (!isPgError(error, PG_UNIQUE_VIOLATION)) throw error;
          throw changes.isPublic
            ? this.alreadyOnSale('Another plan')
            : this.codeTaken('Another plan');
        });
      for (const entry of actions) {
        await this.logs.record(tx, {
          ...entry,
          actorEmail: actor.email,
          target: updated.name,
        });
      }
      return this.view(updated, cinema, subscribers);
    });
  }

  /** Suspended cinemas count: paying puts them back on the same plan. */
  private isSubscribed() {
    return and(
      ne(subscriptions.status, 'cancelled'),
      or(
        eq(subscriptions.planId, plans.id),
        eq(subscriptions.pendingPlanId, plans.id),
      ),
    );
  }

  private async subscribers(tx: Transaction, planId: string): Promise<number> {
    const [{ total }] = await tx
      .select({ total: count() })
      .from(subscriptions)
      .innerJoin(plans, this.isSubscribed())
      .where(eq(plans.id, planId));
    return total;
  }

  private async fromPaystack(planCode: string): Promise<PaystackPlanView> {
    let plan: SyncedPlan;
    try {
      plan = await this.billingClient.getPlan(planCode);
    } catch (error) {
      if (!(error instanceof PaymentProviderError)) throw error;
      if (error.kind === 'auth') throw this.keyRejected();
      throw error.kind === 'rejected'
        ? new CodedException(
            HttpStatus.UNPROCESSABLE_ENTITY,
            'plan_code_not_found',
            'Paystack has no plan with this code',
          )
        : new CodedException(
            HttpStatus.BAD_GATEWAY,
            'payment_provider_unavailable',
            'Paystack is unavailable. Try again shortly.',
          );
    }

    if (!SOLD_INTERVALS.includes(plan.interval as SoldInterval)) {
      throw new CodedException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        'plan_interval_unsupported',
        'Only monthly and annual plans can be sold',
      );
    }
    return plan as PaystackPlanView;
  }

  private async assertCanSell(tx: Transaction, plan: Plan): Promise<void> {
    if (!plan.planCode) {
      throw new CodedException(
        HttpStatus.CONFLICT,
        'plan_not_connected',
        'Add the Paystack code first',
      );
    }
    const [other] = await tx
      .select({ name: plans.name })
      .from(plans)
      .where(
        and(
          eq(plans.tier, plan.tier),
          eq(plans.interval, plan.interval),
          plan.organizationId
            ? eq(plans.organizationId, plan.organizationId)
            : isNull(plans.organizationId),
          eq(plans.isPublic, true),
          eq(plans.isActive, true),
          ne(plans.id, plan.id),
        ),
      );
    if (other) throw this.alreadyOnSale(other.name);
  }

  /** Subscribers agreed to these limits, and Paystack keeps billing them on the old code. */
  private assertNoSubscribers(subscribers: number): void {
    if (!subscribers) return;
    throw new CodedException(
      HttpStatus.CONFLICT,
      'plan_has_subscribers',
      `${subscribers} ${pluralize('cinema', subscribers)} subscribed; add a new plan and retire this one`,
      { subscribers },
    );
  }

  private assertAnnual(interval: PlanInterval): void {
    if (interval === 'annually') return;
    throw new CodedException(
      HttpStatus.BAD_REQUEST,
      'discount_annual_only',
      'Only annual plans can show a discount',
    );
  }

  private codeTaken(name: string): CodedException {
    return new CodedException(
      HttpStatus.CONFLICT,
      'plan_code_taken',
      `${name} already uses this code`,
      { name },
    );
  }

  private alreadyOnSale(name: string): CodedException {
    return new CodedException(
      HttpStatus.CONFLICT,
      'plan_already_on_sale',
      `${name} is on sale; hide or retire it first`,
      { name },
    );
  }

  private keyRejected(): CodedException {
    return new CodedException(
      HttpStatus.BAD_GATEWAY,
      'billing_key_rejected',
      'Check PAYSTACK_BILLING_SECRET_KEY: Paystack rejected it, or it is missing',
    );
  }

  private view(
    plan: Plan,
    cinema: PlatformCinema | null,
    subscribers: number,
  ): PlatformPlanView {
    return {
      id: plan.id,
      key: plan.key,
      name: plan.name,
      tier: plan.tier,
      interval: plan.interval,
      planCode: plan.planCode,
      amount: plan.amount,
      currency: plan.currency,
      discount: plan.discount,
      entitlements: plan.entitlements,
      status: statusOf(plan),
      cinema,
      subscribers,
      syncedAt: plan.syncedAt,
    };
  }
}
