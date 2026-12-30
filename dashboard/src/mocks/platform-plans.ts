import type {
  NewPlan,
  PaystackPlan,
  PlatformCinema,
  PlanChanges,
  PlanStatus,
  PlatformLog,
  PlatformPlan,
} from '@/lib/types';
import { type Context, id, MockError, now, type Route } from './context';
import { OTHER_CINEMAS } from './billing';
import { record, signedIn, superAdminOnly } from './platform';

/** Prices that changed in Paystack since the sample data was copied from it. */
const NEW_PRICES: Record<string, number> = {
  PLN_demo_pro_annually: 270_000_000,
};

/** Paystack, as far as the demo goes: it knows every code, unless it says "missing". */
const paystackPlan = (planCode: string): PaystackPlan => {
  if (/missing/i.test(planCode)) {
    throw new MockError(422, 'plan_code_not_found', 'No plan with this code');
  }
  const isYearly = /annual|year/i.test(planCode);
  return {
    name: isYearly ? 'Yearly 2027' : 'Monthly 2027',
    planCode,
    interval: isYearly ? 'annually' : 'monthly',
    amount: isYearly ? 285_000_000 : 30_000_000,
    currency: 'NGN',
  };
};

const lookup = ({ data }: Context, planCode: string): PaystackPlan => {
  const taken = data.plans.find((plan) => plan.planCode === planCode);
  if (taken) {
    throw new MockError(409, 'plan_code_taken', 'Already used', {
      name: taken.name,
    });
  }
  return paystackPlan(planCode);
};

/** Counts the demo's own cinema on top of the made-up ones. */
const view = ({ data }: Context, plan: PlatformPlan): PlatformPlan => ({
  ...plan,
  subscribers:
    plan.subscribers +
    data.organizations.filter(({ billing: { subscription } }) =>
      Boolean(
        subscription &&
        subscription.status !== 'cancelled' &&
        [subscription.planId, subscription.pendingPlanId].includes(plan.id),
      ),
    ).length,
});

const cinemasOf = ({ data }: Context): PlatformCinema[] =>
  [
    ...data.organizations.map(({ id: cinemaId, name, slug }) => ({
      id: cinemaId,
      name,
      slug,
    })),
    ...OTHER_CINEMAS,
  ].sort((a, b) => a.name.localeCompare(b.name));

const statusAction = (
  from: PlanStatus,
  to: PlanStatus,
): PlatformLog['action'] => {
  if (to === 'on_sale') return 'plan.shown';
  if (to === 'retired') return 'plan.retired';
  return from === 'retired' ? 'plan.restored' : 'plan.hidden';
};

const change = (
  context: Context,
  plan: PlatformPlan,
  { planCode, entitlements, discount, status }: PlanChanges,
  actor: string,
) => {
  const { data } = context;
  const { subscribers } = view(context, plan);
  const requireUnused = () => {
    if (subscribers) {
      throw new MockError(409, 'plan_has_subscribers', 'Its limits are locked');
    }
  };
  const log = (
    action: PlatformLog['action'],
    details: PlatformLog['details'] = null,
  ) => record(context, action, plan.name, actor, details);

  if (planCode && planCode !== plan.planCode) {
    requireUnused();
    const remote = lookup(context, planCode);
    if (remote.interval !== plan.interval) {
      throw new MockError(409, 'plan_interval_mismatch', 'Another interval');
    }
    const from = plan.planCode;
    Object.assign(plan, remote, { syncedAt: now() });
    log('plan.code_changed', { from, to: planCode });
  }
  if (
    entitlements &&
    Object.entries(entitlements).some(
      ([key, value]) =>
        plan.entitlements[key as keyof typeof entitlements] !== value,
    )
  ) {
    requireUnused();
    plan.entitlements = entitlements;
    log('plan.limits_changed');
  }
  if (discount !== undefined && discount !== plan.discount) {
    const from = plan.discount;
    plan.discount = discount;
    log('plan.discount_changed', { from, to: discount });
  }
  if (status && status !== plan.status) {
    const rival = data.plans.find(
      (other) =>
        other !== plan &&
        other.tier === plan.tier &&
        other.interval === plan.interval &&
        other.cinema?.id === plan.cinema?.id &&
        other.status === 'on_sale',
    );
    if (status === 'on_sale' && rival) {
      throw new MockError(409, 'plan_already_on_sale', 'One at a time', {
        name: rival.name,
      });
    }
    const from = plan.status;
    plan.status = status;
    log(statusAction(from, status));
  }
};

export const platformPlanRoutes: Route<Context>[] = [
  [
    'GET',
    /^\/platform\/cinemas$/,
    signedIn((context) => {
      const search = (context.query.get('search') ?? '').trim().toLowerCase();
      return {
        data: cinemasOf(context)
          .filter(({ name, slug }) =>
            [name.toLowerCase(), slug].some((text) => text.includes(search)),
          )
          .slice(0, 10),
      };
    }),
  ],
  [
    'GET',
    /^\/platform\/plans$/,
    signedIn((context) => ({
      data: context.data.plans.map((plan) => view(context, plan)),
    })),
  ],
  [
    'POST',
    /^\/platform\/plans\/lookup$/,
    signedIn((context) => ({
      data: lookup(context, (context.body as { planCode: string }).planCode),
    })),
  ],
  [
    'POST',
    /^\/platform\/plans\/refresh$/,
    signedIn(({ data }) => {
      let changed = 0;
      for (const plan of data.plans) {
        const price = NEW_PRICES[plan.planCode ?? ''] ?? plan.amount;
        if (price !== plan.amount) changed++;
        Object.assign(plan, { amount: price, syncedAt: now() });
      }
      return { data: { changed, failed: [] } };
    }),
  ],
  [
    'POST',
    /^\/platform\/plans$/,
    superAdminOnly((context, me) => {
      const { planCode, tier, organizationId, entitlements, discount } =
        context.body as NewPlan;
      const cinema =
        cinemasOf(context).find((item) => item.id === organizationId) ?? null;
      if ((tier === 'enterprise') !== Boolean(cinema)) {
        throw new MockError(404, 'NotFound', 'Cinema not found');
      }
      const plan: PlatformPlan = {
        ...lookup(context, planCode),
        id: id(),
        tier,
        entitlements,
        discount: discount ?? null,
        status: 'hidden',
        cinema,
        subscribers: 0,
        syncedAt: now(),
      };
      context.data.plans.push(plan);
      record(context, 'plan.added', plan.name, me.email);
      return { status: 201, data: plan };
    }),
  ],
  [
    'PATCH',
    /^\/platform\/plans\/([^/]+)$/,
    superAdminOnly((context, me) => {
      const plan = context.data.plans.find(
        (item) => item.id === context.params[0],
      );
      if (!plan) throw new MockError(404, 'NotFound', 'Plan not found');
      change(context, plan, context.body as PlanChanges, me.email);
      return { data: view(context, plan) };
    }),
  ],
];
