import type { Tone } from '@/components/shared/status-dot';
import type { PlanEntitlements, Subscription } from './types';

const DAY_MS = 24 * 60 * 60_000;

/** Where a cinema stands, in a word or two. */
export const cinemaStatus = (
  subscription: Subscription | null,
): { tone: Tone; label: string } => {
  switch (subscription?.status) {
    case undefined:
      return { tone: 'over', label: 'No plan' };
    case 'past_due':
      return { tone: 'bad', label: 'Payment missed' };
    case 'suspended':
      return { tone: 'bad', label: 'Live sales off' };
    case 'cancelled':
      return { tone: 'over', label: 'Plan ended' };
    case 'active':
      return !subscription.pendingPlanId &&
        (subscription.cancelAtPeriodEnd || subscription.isDiscontinued)
        ? { tone: 'waiting', label: 'Ending' }
        : { tone: 'good', label: 'Paid' };
  }
};

export const owesPayment = (
  subscription: Subscription | null,
): subscription is Subscription =>
  subscription?.status === 'past_due' || subscription?.status === 'suspended';

/** Added to the date they already have, or to today once that has passed. */
export const laterDate = (
  { graceEndsAt }: Pick<Subscription, 'graceEndsAt'>,
  days: number,
  now: number,
): string =>
  new Date(
    Math.max(now, graceEndsAt ? Date.parse(graceEndsAt) : 0) + days * DAY_MS,
  ).toISOString();

/** The limits that aren't the plan's own. */
export const customOnly = (
  limits: PlanEntitlements,
  plan: PlanEntitlements,
): Partial<PlanEntitlements> =>
  Object.fromEntries(
    Object.entries(limits).filter(
      ([key, value]) => plan[key as keyof PlanEntitlements] !== value,
    ),
  );
