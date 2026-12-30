import { countOf, LIMITED } from './errors';
import { formatMoney } from './money';
import { formatDay } from './schedule';
import type {
  BillingOverview,
  Entitlements,
  Plan,
  PlanUsage,
  Subscription,
  TicketUsage,
} from './types';

const DAY_MS = 24 * 60 * 60_000;
/** The API emails a warning at the same share. */
const NEAR_LIMIT = 0.8;

export type ResourceKey =
  | 'locations.max'
  | 'screens.max'
  | 'members.max'
  | 'api_keys.live.max'
  | 'webhook_endpoints.live.max';

export const RESOURCES: {
  key: ResourceKey;
  label: string;
  href: string;
  count: (usage: PlanUsage) => number;
}[] = [
  {
    key: 'locations.max',
    label: 'Locations',
    href: '/locations',
    count: ({ locations }) => locations,
  },
  {
    key: 'screens.max',
    label: 'Screens',
    href: '/locations',
    count: ({ screens }) => screens,
  },
  {
    key: 'members.max',
    label: 'People',
    href: '/settings/team',
    count: ({ staff }) => staff.members + staff.pendingInvites,
  },
  {
    key: 'api_keys.live.max',
    label: 'Live API keys',
    href: '/settings/api-keys',
    count: ({ liveApiKeys }) => liveApiKeys,
  },
  {
    key: 'webhook_endpoints.live.max',
    label: 'Live webhooks',
    href: '/settings/webhooks',
    count: ({ liveWebhookEndpoints }) => liveWebhookEndpoints,
  },
];

/** What has to go before a cinema fits a smaller plan: "Archive 2 locations". */
export const toRemove = (usage: PlanUsage, limits: Entitlements) =>
  RESOURCES.flatMap(({ key, href, count }) => {
    const extra = count(usage) - limits[key];
    return extra > 0
      ? [{ key, href, text: `${LIMITED[key].room} ${countOf(key, extra)}` }]
      : [];
  });

export const TIER_NAMES: Record<Plan['tier'], string> = {
  basic: 'Basic',
  pro: 'Pro',
  enterprise: 'Enterprise',
};

/** "Pro yearly", for telling a tier's two plans apart. */
export const planName = ({ tier, interval }: Plan) =>
  `${TIER_NAMES[tier]} ${interval === 'annually' ? 'yearly' : 'monthly'}`;

export const EVERY: Record<Plan['interval'], string> = {
  monthly: 'a month',
  annually: 'a year',
};

export const priceOf = ({ amount, currency }: Plan) =>
  amount !== null && currency ? formatMoney(amount, currency) : null;

/** Where a subscription stands, in a sentence. */
export const subscriptionText = (
  {
    status,
    plan,
    currentPeriodEnd,
    nextPaymentDate,
    graceEndsAt,
    cancelAtPeriodEnd,
    isDiscontinued,
  }: Subscription,
  pending: Plan | undefined,
): string => {
  const end = currentPeriodEnd && formatDay(currentPeriodEnd);
  switch (status) {
    case 'past_due':
      return graceEndsAt
        ? `Payment missed. Everything keeps working until ${formatDay(graceEndsAt)}.`
        : 'Payment missed.';
    case 'suspended':
      return 'Not paid for, so live sales are off.';
    case 'cancelled':
      return end ? `Ended ${end}.` : 'This plan has ended.';
  }
  if (pending) {
    return planName(pending) === planName(plan)
      ? `Switches to the ${isDiscontinued ? 'current plan' : 'new price'} on ${end}.`
      : `Moves to ${planName(pending)} on ${end}.`;
  }
  if (cancelAtPeriodEnd || isDiscontinued)
    return `Ends ${end} and won’t renew.`;
  const price = priceOf(plan);
  return nextPaymentDate
    ? `Renews ${formatDay(nextPaymentDate)}${price ? ` for ${price}` : ''}.`
    : 'Paid for and running.';
};

const TIERS = Object.keys(TIER_NAMES);
/** The API ranks plans the same way: by tier, then yearly over monthly. */
const rankOf = ({ tier, interval }: Plan) =>
  TIERS.indexOf(tier) * 2 + (interval === 'annually' ? 1 : 0);

/** While it's on, a plan can be changed but not bought again. */
export const isLive = (
  subscription: Subscription | null,
): subscription is Subscription =>
  subscription?.status === 'active' || subscription?.status === 'past_due';

/** `switch` is to the plan now on sale in place of the current one, such as a new Enterprise price. */
export type PlanMove =
  'subscribe' | 'current' | 'switch' | 'upgrade' | 'downgrade';

export const moveTo = (
  plan: Plan,
  subscription: Subscription | null,
): PlanMove => {
  if (!isLive(subscription)) return 'subscribe';
  const step = rankOf(plan) - rankOf(subscription.plan);
  if (step) return step > 0 ? 'upgrade' : 'downgrade';
  return plan.id === subscription.plan.id ? 'current' : 'switch';
};

/** The plan on sale in place of a discontinued one, until the cinema has switched. */
export const replacementOf = ({
  plans,
  subscription,
}: BillingOverview): Plan | undefined =>
  subscription?.isDiscontinued && !subscription.pendingPlanId
    ? plans.find((plan) => rankOf(plan) === rankOf(subscription.plan))
    : undefined;

/** What to show for an interval. An Enterprise plan stays in view when it has no other interval. */
export const plansFor = (plans: Plan[], interval: Plan['interval']): Plan[] => {
  const enterprise = plans.filter(({ tier }) => tier === 'enterprise');
  return [
    ...(enterprise.length > 1
      ? enterprise.filter((plan) => plan.interval === interval)
      : enterprise),
    ...plans.filter(
      (plan) => plan.tier !== 'enterprise' && plan.interval === interval,
    ),
  ];
};

/** Why a move can't be made now, if it can't. */
export const blockedMove = (
  move: PlanMove,
  subscription: Subscription | null,
): string | null => {
  if (!isLive(subscription) || move === 'current') return null;
  if (subscription.pendingPlanId) return 'A change is already on its way.';
  if (move === 'upgrade') return null;
  if (
    move === 'switch' &&
    (subscription.isDiscontinued || subscription.status === 'active')
  ) {
    return null;
  }
  if (subscription.status === 'past_due') {
    return subscription.isDiscontinued
      ? 'You can choose this once your plan ends.'
      : 'Pay for your plan first.';
  }
  return subscription.cancelAtPeriodEnd
    ? 'You can choose this once your plan ends.'
    : null;
};

const percent = new Intl.NumberFormat('en', {
  style: 'percent',
  maximumFractionDigits: 1,
});

/** 0.155 is "15.5%". */
export const discountText = (discount: number) => percent.format(discount);

/** "Save 15% when you pay yearly", on plans with a discount. */
export const discountTag = ({ interval, discount }: Plan) =>
  interval === 'annually' && discount
    ? `Save ${discountText(discount)} when you pay yearly`
    : null;

/** What a year costs less than twelve months, or null when it doesn't. */
export const yearlySaving = (plans: Plan[], tier: Plan['tier']) => {
  const amountOf = (interval: Plan['interval']) =>
    plans.find((plan) => plan.tier === tier && plan.interval === interval)
      ?.amount;
  const monthly = amountOf('monthly');
  const yearly = amountOf('annually');
  if (!monthly || !yearly) return null;
  const saving = monthly * 12 - yearly;
  return saving > 0 ? saving : null;
};

/** Whole days from now, counting the last one. */
export const daysUntil = (at: string, now: number) =>
  Math.max(0, Math.ceil((Date.parse(at) - now) / DAY_MS));

/** The paid period as holes in a card: one a day, or one a month for a year. */
export const punchCard = (
  { plan, currentPeriodStart, currentPeriodEnd }: Subscription,
  now: Date,
) => {
  if (!currentPeriodStart || !currentPeriodEnd) return null;
  const start = Date.parse(currentPeriodStart);
  const end = Date.parse(currentPeriodEnd);
  if (end <= start) return null;

  const holes =
    plan.interval === 'annually' ? 12 : Math.round((end - start) / DAY_MS);
  const share = (now.getTime() - start) / (end - start);
  return {
    holes,
    punched: Math.min(holes, Math.max(0, Math.floor(share * holes))),
    daysLeft: daysUntil(currentPeriodEnd, now.getTime()),
  };
};

/** The day the ticket count starts again: monthly, on the day the plan began, or the month's last. */
export const ticketsResetOn = (
  { periodStart }: TicketUsage,
  startedAt: string,
): string => {
  const start = new Date(periodStart);
  const year = start.getUTCFullYear();
  const next = start.getUTCMonth() + 1;
  const lastDay = new Date(Date.UTC(year, next + 1, 0)).getUTCDate();
  const day = Math.min(new Date(startedAt).getUTCDate(), lastDay);
  return new Date(Date.UTC(year, next, day)).toISOString();
};

const number = (value: number) => value.toLocaleString('en');

export interface BillingAlert {
  title: string;
  body: string;
  /** Live sales have stopped, or will unless something is done. */
  isUrgent: boolean;
  needsPayment?: boolean;
}

/** What an owner has to know about their plan, wherever they are in the dashboard. */
export const billingAlert = ({
  subscription,
  usage: { tickets },
}: BillingOverview): BillingAlert | null => {
  if (!subscription) return null;
  const { isDiscontinued } = subscription;
  if (
    isDiscontinued &&
    (subscription.status === 'suspended' || subscription.status === 'cancelled')
  ) {
    return {
      title: 'Live sales are off',
      body: 'Your plan has been discontinued. Choose a current one to open them again. Tickets you’ve already sold still work at the door.',
      isUrgent: true,
    };
  }
  switch (subscription.status) {
    case 'past_due':
      return {
        title: 'Your last payment didn’t go through',
        body: subscription.graceEndsAt
          ? `${isDiscontinued ? 'Choose a current plan' : 'Pay'} by ${formatDay(subscription.graceEndsAt)} to keep live sales open.`
          : 'Pay now to keep live sales open.',
        isUrgent: true,
        needsPayment: !isDiscontinued,
      };
    case 'suspended':
      return {
        title: 'Live sales are off',
        body: 'Your plan wasn’t paid for. Pay now to open them again. Tickets you’ve already sold still work at the door.',
        isUrgent: true,
        needsPayment: true,
      };
    case 'cancelled':
      return {
        title: 'Your plan has ended',
        body: 'Live sales are off until you choose a new one. Tickets you’ve already sold still work at the door.',
        isUrgent: true,
      };
  }

  const { used, limit, hardStop } = tickets;
  const reset = formatDay(ticketsResetOn(tickets, subscription.startedAt));
  const sold = `You’ve sold ${number(used)} of this month’s ${number(limit)} live tickets.`;
  if (used >= hardStop) {
    return {
      title: 'Live sales have stopped for the month',
      body: `You’ve sold ${number(used)} live tickets, the most your plan allows. ${subscription.plan.tier === 'basic' ? `Upgrade to keep selling, or wait until ${reset}.` : `They open again on ${reset}.`}`,
      isUrgent: true,
    };
  }
  if (isDiscontinued && !subscription.pendingPlanId) {
    const end = subscription.currentPeriodEnd;
    return {
      title: 'Your plan has been discontinued',
      body: `It ${end ? `works until ${formatDay(end)}` : 'won’t renew'}. Switch to a current plan to keep live sales open.`,
      isUrgent: true,
    };
  }
  if (used >= limit) {
    return {
      title: 'You’re over your plan’s ticket limit',
      body: `${sold} Sales stop at ${number(hardStop)}, and the count starts again on ${reset}.`,
      isUrgent: true,
    };
  }
  return used >= limit * NEAR_LIMIT
    ? {
        title: 'You’re close to your plan’s ticket limit',
        body: `${sold} The count starts again on ${reset}.`,
        isUrgent: false,
      }
    : null;
};
