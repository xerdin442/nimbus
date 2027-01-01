import { DEMO_PATH } from '@/lib/demo';
import type {
  Currency,
  Entitlements,
  Plan,
  PlanChoice,
  PlanEntitlements,
  PlanUsage,
  PlatformCinema,
  PlatformPlan,
  Subscription,
  TicketUsage,
} from '@/lib/types';
import { isLive, moveTo, toRemove } from '@/lib/billing';
import {
  id,
  MockError,
  now,
  organizationOf,
  requireManager,
  requireOwner,
  type Route,
  type SignedInContext,
} from './context';
import type { MockData, MockOrganization } from './data';

const CURRENCY: Currency = 'NGN';
/** Off twelve monthly payments, for paying yearly. */
const YEARLY_DISCOUNT = 0.15;

/** Made-up prices, and the same limits as the API's own plans. */
const TIERS: Record<
  'basic' | 'pro',
  { name: string; monthly: number; includes: PlanEntitlements }
> = {
  basic: {
    name: 'Basic',
    monthly: 7_500_000,
    includes: {
      'locations.max': 3,
      'screens.max': 15,
      'members.max': 5,
      'api_keys.live.max': 2,
      'webhook_endpoints.live.max': 1,
      'tickets.monthly': 5_000,
      'reports.history_days': 90,
      'reports.export': false,
      'email.branding': false,
      tmdb_import: false,
      'api.rate_limit_per_sec': 10,
      'activity_logs.retention_days': 30,
      'tickets.hard_stop_pct': 8,
    },
  },
  pro: {
    name: 'Pro',
    monthly: 25_000_000,
    includes: {
      'locations.max': 10,
      'screens.max': 50,
      'members.max': 25,
      'api_keys.live.max': 5,
      'webhook_endpoints.live.max': 3,
      'tickets.monthly': 50_000,
      'reports.history_days': 730,
      'reports.export': true,
      'email.branding': true,
      tmdb_import: true,
      'api.rate_limit_per_sec': 50,
      'activity_logs.retention_days': 365,
      'tickets.hard_stop_pct': 20,
    },
  },
};
/** The same whatever the plan. */
export const TEST_LIMITS = { api_keys: 2, webhook_endpoints: 1 };
const DAY_MS = 24 * 60 * 60_000;
const GRACE_DAYS = 7;
/** Paystack's call comes a moment after the payment. */
const PAYMENT_DELAY_MS = 3500;

export const LAGOON = {
  id: 'org-lagoon',
  name: 'Lagoon Pictures',
  slug: 'lagoon-pictures',
};
export const HARBOUR: PlatformCinema = {
  id: 'org-harbour-cinemas',
  name: 'Harbour Cinemas',
  slug: 'harbour-cinemas',
};
const ENTERPRISE: PlanEntitlements = {
  ...TIERS.pro.includes,
  'locations.max': 40,
  'screens.max': 200,
  'members.max': 100,
  'api_keys.live.max': 20,
  'webhook_endpoints.live.max': 10,
  'tickets.monthly': 250_000,
  'reports.history_days': 1825,
  'api.rate_limit_per_sec': 150,
};

const enterprisePlan = (
  key: string,
  name: string,
  amount: number,
  cinema: PlatformCinema,
  overrides: Partial<PlatformPlan> = {},
): PlatformPlan => ({
  id: `plan-enterprise-${key}`,
  name,
  tier: 'enterprise',
  interval: 'monthly',
  amount,
  currency: CURRENCY,
  discount: null,
  entitlements: ENTERPRISE,
  planCode: `PLN_demo_enterprise_${key.replace('-', '_')}`,
  status: 'on_sale',
  cinema,
  subscribers: 0,
  syncedAt: daysFrom(-0.2),
  ...overrides,
});

export const seedPlans = (): PlatformPlan[] => [
  ...(['basic', 'pro'] as const).flatMap((tier) =>
    (['monthly', 'annually'] as const).map((interval) => ({
      id: `plan-${tier}-${interval}`,
      name: `${TIERS[tier].name} ${interval === 'monthly' ? 'monthly' : 'annual'}`,
      tier,
      interval,
      amount:
        interval === 'monthly'
          ? TIERS[tier].monthly
          : Math.round(TIERS[tier].monthly * 12 * (1 - YEARLY_DISCOUNT)),
      currency: CURRENCY,
      discount: interval === 'annually' ? YEARLY_DISCOUNT : null,
      entitlements: TIERS[tier].includes,
      planCode: `PLN_demo_${tier}_${interval}`,
      status: 'on_sale' as const,
      cinema: null,
      subscribers: 0,
      syncedAt: daysFrom(-0.2),
    })),
  ),
  enterprisePlan('lagoon', 'Lagoon Enterprise 2027', 70_000_000, LAGOON),
  enterprisePlan('lagoon-first', 'Lagoon Enterprise', 60_000_000, LAGOON, {
    status: 'hidden',
  }),
  enterprisePlan('harbour', 'Harbour Enterprise', 900_000_000, HARBOUR, {
    interval: 'annually',
  }),
  {
    id: 'plan-pro-next',
    name: 'Pro monthly 2027',
    tier: 'pro',
    interval: 'monthly',
    amount: 28_000_000,
    currency: CURRENCY,
    discount: null,
    entitlements: { ...TIERS.pro.includes, 'locations.max': 15 },
    planCode: 'PLN_demo_pro_next',
    status: 'hidden',
    cinema: null,
    subscribers: 0,
    syncedAt: daysFrom(-0.2),
  },
  {
    id: 'plan-basic-first',
    name: 'Basic monthly 2025',
    tier: 'basic',
    interval: 'monthly',
    amount: 6_000_000,
    currency: CURRENCY,
    discount: null,
    entitlements: TIERS.basic.includes,
    planCode: 'PLN_demo_basic_first',
    status: 'retired',
    cinema: null,
    subscribers: 0,
    syncedAt: daysFrom(-0.2),
  },
];

/** The saved plans, for looking one up without passing them around. */
let catalog: PlatformPlan[] = [];
export const loadPlans = (plans: PlatformPlan[]) => (catalog = plans);
/** Everyone's plans, and the cinema's own Enterprise ones. */
const onSaleTo = (organization: MockOrganization) =>
  catalog.filter(
    ({ status, cinema }) =>
      status === 'on_sale' && (!cinema || cinema.id === organization.id),
  );
const planOf = (planId: string) => catalog.find((plan) => plan.id === planId)!;

/** What an owner gets to see of a plan. */
const planView = ({
  id: planId,
  name,
  tier,
  interval,
  amount,
  currency,
  discount,
  entitlements,
}: PlatformPlan): Plan => ({
  id: planId,
  name,
  tier,
  interval,
  amount,
  currency,
  discount,
  entitlements,
});

export type MockSubscription = Omit<Subscription, 'plan' | 'isDiscontinued'> & {
  planId: string;
};

export interface MockBilling {
  subscription: MockSubscription | null;
  email: string | null;
  ticketsSold: number;
  /** Paid for, but Paystack hasn't said so yet. */
  checkout: { planId: string; paidAt: string } | null;
}

export const NO_BILLING: MockBilling = {
  subscription: null,
  email: null,
  ticketsSold: 0,
  checkout: null,
};

const after = (at: string, { interval }: Plan): string => {
  const date = new Date(at);
  if (interval === 'annually') date.setUTCFullYear(date.getUTCFullYear() + 1);
  else date.setUTCMonth(date.getUTCMonth() + 1);
  return date.toISOString();
};

const daysFrom = (days: number) =>
  new Date(Date.now() + days * DAY_MS).toISOString();

export const startOf = (planId: string, at: string): MockSubscription => {
  const end = after(at, planOf(planId));
  return {
    id: id(),
    planId,
    status: 'active',
    currentPeriodStart: at,
    currentPeriodEnd: end,
    nextPaymentDate: end,
    graceEndsAt: null,
    startedAt: at,
    cancelAtPeriodEnd: false,
    pendingPlanId: null,
  };
};

/** Every state billing can be in, to look at in the demo. */
export const BILLING_SAMPLES = {
  pro: 'On Pro, all paid',
  busy: 'Close to the ticket limit',
  past_due: 'Payment failed',
  suspended: 'Live sales off',
  enterprise: 'New Enterprise price',
  discontinued: 'Plan discontinued',
  ended: 'Discontinued plan ended',
  none: 'No plan yet',
} as const;
export type BillingSample = keyof typeof BILLING_SAMPLES;

export const sampleBilling = (
  sample: BillingSample,
  email: string,
): MockBilling => {
  if (sample === 'none') return NO_BILLING;
  if (sample === 'discontinued' || sample === 'ended') {
    const old = startOf('plan-basic-first', daysFrom(-20));
    return {
      email,
      checkout: null,
      ticketsSold: 1_840,
      subscription:
        sample === 'ended'
          ? {
              ...old,
              status: 'cancelled',
              currentPeriodEnd: daysFrom(-1),
              nextPaymentDate: daysFrom(-1),
            }
          : old,
    };
  }
  const subscription = startOf(
    sample === 'enterprise'
      ? 'plan-enterprise-lagoon-first'
      : 'plan-pro-monthly',
    daysFrom(-12),
  );
  return {
    email,
    checkout: null,
    ticketsSold: sample === 'busy' ? 43_180 : 15_480,
    subscription:
      sample === 'past_due'
        ? {
            ...subscription,
            status: 'past_due',
            graceEndsAt: daysFrom(GRACE_DAYS - 2),
          }
        : sample === 'suspended'
          ? {
              ...subscription,
              status: 'suspended',
              graceEndsAt: daysFrom(-1),
            }
          : subscription,
  };
};

/** What billing needs to know about a cinema, the demo's own or a made-up one. */
type Billed = Pick<MockOrganization, 'billing' | 'customLimits'>;

export const subscriptionOf = ({
  billing: { subscription },
}: Billed): Subscription | null => {
  if (!subscription) return null;
  const { planId, ...rest } = subscription;
  const plan = planOf(planId);
  return {
    ...rest,
    plan: planView(plan),
    isDiscontinued: plan.status === 'retired',
  };
};

export const requireLivePlan = (context: SignedInContext) => {
  if (!isLive(subscriptionOf(organizationOf(context)))) {
    throw new MockError(
      403,
      'subscription_inactive',
      'Live mode needs an active subscription',
    );
  }
};

/** Practice sales are open to everyone. Live ones need a set-up cinema with a plan. */
export const requireSales = (context: SignedInContext) => {
  if (context.mode === 'test') return;
  if (!organizationOf(context).verification.isVerified) {
    throw new MockError(
      403,
      'org_not_verified',
      'Connect your live Paystack key and an email provider to use live mode',
    );
  }
  requireLivePlan(context);
};

const withCustom = <T extends Entitlements>(
  { customLimits }: Billed,
  limits: T,
): T => ({
  ...limits,
  ...Object.fromEntries(customLimits.map(({ key, value }) => [key, value])),
});

/** What its plan includes, or Basic without one. A suspended plan still counts. */
export const planLimitsOf = ({
  billing: { subscription },
}: Billed): PlanEntitlements =>
  subscription && subscription.status !== 'cancelled'
    ? planOf(subscription.planId).entitlements
    : TIERS.basic.includes;

/** The plan's, or Basic's without one. Before a move to a smaller plan, it can't grow past that one. */
export const entitlementsOf = (
  organization: MockOrganization,
): Entitlements => {
  const subscription = subscriptionOf(organization);
  if (!isLive(subscription)) {
    return withCustom(organization, TIERS.basic.includes);
  }
  const { plan, pendingPlanId } = subscription;
  const current = withCustom(organization, plan.entitlements);
  if (!pendingPlanId) return current;
  const next = withCustom(organization, planOf(pendingPlanId).entitlements);
  return Object.fromEntries(
    Object.entries(current).map(([key, value]) => [
      key,
      key.endsWith('.max')
        ? Math.min(value as number, next[key as keyof Entitlements] as number)
        : value,
    ]),
  ) as unknown as Entitlements;
};

export const requireFeature = (
  context: SignedInContext,
  key: 'tmdb_import' | 'reports.export' | 'email.branding',
) => {
  requireManager(context);
  if (!entitlementsOf(organizationOf(context))[key]) {
    throw new MockError(
      403,
      'feature_not_in_plan',
      `Your plan does not include ${key}`,
      { key },
    );
  }
};

/** Lets payments arrive, and periods end or renew. */
export const settleBilling = ({ organizations, platform }: MockData) => {
  for (const { billing } of [...organizations, ...platform.cinemas]) {
    const { checkout } = billing;
    if (
      checkout &&
      Date.now() - Date.parse(checkout.paidAt) >= PAYMENT_DELAY_MS
    ) {
      billing.subscription = startOf(checkout.planId, checkout.paidAt);
      billing.checkout = null;
      billing.ticketsSold = 0;
    }

    let current = billing.subscription;
    while (
      current?.status === 'active' &&
      Date.parse(current.currentPeriodEnd!) <= Date.now()
    ) {
      const end = current.currentPeriodEnd!;
      const isEnding =
        current.cancelAtPeriodEnd ||
        planOf(current.planId).status === 'retired';
      if (isEnding && !current.pendingPlanId) {
        current = { ...current, status: 'cancelled', cancelAtPeriodEnd: false };
      } else {
        const { startedAt } = current;
        current = {
          ...startOf(current.pendingPlanId ?? current.planId, end),
          startedAt,
        };
        billing.ticketsSold = 0;
      }
      billing.subscription = current;
    }
  }
};

/** Usage months follow the day the plan started, even on a yearly plan. */
const monthStart = (startedAt: string): string => {
  const start = new Date(startedAt);
  for (;;) {
    const next = new Date(start);
    next.setUTCMonth(next.getUTCMonth() + 1);
    if (next.getTime() > Date.now()) return start.toISOString();
    start.setTime(next.getTime());
  }
};

export const ticketsOf = (
  { subscription, ticketsSold }: MockBilling,
  limits: PlanEntitlements,
): TicketUsage => {
  const limit = limits['tickets.monthly'];
  return {
    used: ticketsSold,
    limit,
    hardStop: Math.floor(limit * (1 + limits['tickets.hard_stop_pct'] / 100)),
    periodStart: monthStart(subscription?.startedAt ?? now()),
  };
};

/** Its plan and its own limits together. */
export const fullLimitsOf = (organization: Billed): PlanEntitlements =>
  withCustom(organization, planLimitsOf(organization));

export const countsOf = (
  data: MockData,
  organization: MockOrganization,
): Omit<PlanUsage, 'tickets'> => {
  const own = <T extends { organizationId: string }>(items: T[]) =>
    items.filter((item) => item.organizationId === organization.id);

  return {
    locations: own(data.locations).filter((item) => !item.archivedAt).length,
    screens: own(data.screens).filter((item) => !item.archivedAt).length,
    staff: {
      members: own(data.users).length,
      pendingInvites: own(data.invitations).length,
    },
    liveApiKeys: own(data.apiKeys).filter(
      (key) => key.livemode && !key.revokedAt,
    ).length,
    liveWebhookEndpoints: own(data.webhookEndpoints).filter(
      ({ mode, enabled }) => mode === 'live' && enabled,
    ).length,
  };
};

const usageOf = (context: SignedInContext): PlanUsage => {
  const organization = organizationOf(context);
  return {
    ...countsOf(context.data, organization),
    tickets: ticketsOf(organization.billing, {
      ...fullLimitsOf(organization),
      ...entitlementsOf(organization),
    }),
  };
};

const conflict = (code: string, message: string, details?: object) =>
  new MockError(409, code, message, details as Record<string, unknown>);

const checkoutFor = (organization: MockOrganization, planId: string) => {
  organization.billing = {
    ...organization.billing,
    checkout: { planId, paidAt: now() },
  };
  const reference = `nmb-sub-${id().slice(0, 8)}`;
  return {
    data: {
      reference,
      // Straight back to the page Paystack returns to, since the demo never leaves the browser.
      authorizationUrl: `${DEMO_PATH}/billing?reference=${reference}`,
    },
  };
};

const chosen = (context: SignedInContext) => {
  const choice = context.body as PlanChoice;
  const plan = onSaleTo(organizationOf(context)).find(
    ({ id: planId }) => planId === choice.planId,
  );
  if (!plan) throw new MockError(404, 'NotFound', 'Plan not found');
  return { plan, email: choice.billingEmail };
};

const currentOf = (organization: MockOrganization) => {
  const subscription = subscriptionOf(organization);
  if (!isLive(subscription)) {
    throw conflict('subscription_not_active', 'This plan isn’t active');
  }
  return subscription;
};

const ownBilling = (context: SignedInContext) => {
  requireOwner(context);
  return organizationOf(context);
};

export const billingRoutes: Route<SignedInContext>[] = [
  // Not in the API: shows billing in another state while trying the demo.
  [
    'POST',
    /^\/demo\/billing$/,
    (context) => {
      ownBilling(context).billing = sampleBilling(
        (context.body as { sample: BillingSample }).sample,
        context.user.email,
      );
      return { status: 204 };
    },
  ],
  [
    'GET',
    /^\/dashboard\/billing$/,
    (context) => {
      const organization = ownBilling(context);
      return {
        data: {
          plans: onSaleTo(organization).map((plan) => ({
            ...planView(plan),
            entitlements: withCustom(organization, plan.entitlements),
          })),
          subscription: subscriptionOf(organization),
          entitlements: entitlementsOf(organization),
          usage: usageOf(context),
          billingEmail: organization.billing.email,
        },
      };
    },
  ],
  [
    'POST',
    /^\/dashboard\/billing\/(subscribe|upgrade)$/,
    (context) => {
      const organization = ownBilling(context);
      const { plan, email } = chosen(context);
      const subscription = subscriptionOf(organization);
      if (context.params[0] === 'subscribe') {
        if (isLive(subscription)) {
          throw conflict('subscription_exists', 'You already have a plan');
        }
      } else if (
        moveTo(plan, currentOf(organization)) !== 'upgrade' &&
        !(
          subscription?.status === 'past_due' &&
          moveTo(plan, subscription) === 'switch'
        )
      ) {
        throw conflict(
          'not_an_upgrade',
          'Choose a plan above your current one',
        );
      }
      const billingEmail = email ?? organization.billing.email;
      if (!billingEmail) {
        throw new MockError(
          400,
          'billing_email_required',
          'Add a billing email first',
        );
      }
      organization.billing = { ...organization.billing, email: billingEmail };
      return { ...checkoutFor(organization, plan.id), status: 201 };
    },
  ],
  [
    'POST',
    /^\/dashboard\/billing\/(downgrade|switch)$/,
    (context) => {
      const organization = ownBilling(context);
      const current = currentOf(organization);
      const isSwitch = context.params[0] === 'switch';
      const plan = isSwitch
        ? onSaleTo(organization).find(
            (other) => moveTo(other, current) === 'switch',
          )
        : chosen(context).plan;
      if (!plan) {
        throw conflict('plan_not_available', 'Nothing has replaced it yet');
      }
      if (!isSwitch && moveTo(plan, current) !== 'downgrade') {
        throw conflict(
          'not_a_downgrade',
          'Choose a plan below your current one',
        );
      }
      if (current.pendingPlanId) {
        throw conflict('plan_change_pending', 'A change is already on its way');
      }
      const violations = toRemove(
        usageOf(context),
        withCustom(organization, plan.entitlements),
      );
      if (violations.length) {
        throw conflict(
          'downgrade_blocked',
          'Remove a few things until you fit the smaller plan',
          { violations },
        );
      }
      const subscription = organization.billing.subscription!;
      subscription.pendingPlanId = plan.id;
      subscription.cancelAtPeriodEnd = true;
      return {
        status: isSwitch ? 200 : 201,
        data: { pendingPlanId: plan.id, startsAt: current.nextPaymentDate },
      };
    },
  ],
  [
    'POST',
    /^\/dashboard\/billing\/cancel$/,
    (context) => {
      const organization = ownBilling(context);
      currentOf(organization);
      organization.billing.subscription!.cancelAtPeriodEnd = true;
      return { data: { cancelAtPeriodEnd: true } };
    },
  ],
  [
    'POST',
    /^\/dashboard\/billing\/pay-now$/,
    (context) => {
      const organization = ownBilling(context);
      const { subscription } = organization.billing;
      if (
        subscription?.status !== 'past_due' &&
        subscription?.status !== 'suspended'
      ) {
        throw conflict('subscription_current', 'Your plan is already paid for');
      }
      if (planOf(subscription.planId).status === 'retired') {
        throw conflict('plan_discontinued', 'Choose another plan');
      }
      return checkoutFor(organization, subscription.planId);
    },
  ],
  [
    'GET',
    /^\/dashboard\/billing\/manage-link$/,
    (context) => {
      ownBilling(context);
      throw new MockError(
        400,
        'demo_only',
        'This opens Paystack’s page for changing your card, which the demo doesn’t have.',
      );
    },
  ],
];
