import type { Tone } from '@/components/shared/status-dot';
import { TIER_NAMES } from './billing';
import type { Plan, PlanEntitlements, PlatformPlan } from './types';

/** "15.5" for the discount field. */
export const discountInput = (discount: number | null) =>
  discount === null ? '' : String(Number((discount * 100).toFixed(1)));

/** What someone typed as a share of 1. Empty is no discount, and undefined isn't one. */
export const parseDiscount = (text: string): number | null | undefined => {
  const plain = text.replace('%', '').trim();
  if (!plain) return null;
  if (!/^\d{1,2}(\.\d)?$/.test(plain) || !Number(plain)) return undefined;
  return Number((Number(plain) / 100).toFixed(3));
};

/** "1 cinema is subscribed", "6 cinemas are subscribed", "Harbour Cinemas is subscribed" */
export const subscribedText = ({
  subscribers,
  cinema,
}: Pick<PlatformPlan, 'subscribers' | 'cinema'>) => {
  if (cinema) {
    return `${cinema.name} ${subscribers ? 'is' : 'isn’t'} subscribed`;
  }
  return subscribers === 1
    ? '1 cinema is subscribed'
    : `${subscribers || 'No'} cinemas are subscribed`;
};

const byInterval = (plans: PlatformPlan[]) =>
  [...plans].sort((a, b) => b.interval.localeCompare(a.interval));
const ORDER = { on_sale: 0, hidden: 1, retired: 2 };

const cinemaName = ({ cinema }: PlatformPlan) => cinema?.name ?? '';

/** Each tier's plans: what cinemas can buy first, monthly before yearly. Enterprise goes by cinema. */
export const byTier = (plans: PlatformPlan[]) =>
  (Object.keys(TIER_NAMES) as Plan['tier'][])
    .map((tier) => ({
      tier,
      plans: byInterval(plans.filter((plan) => plan.tier === tier)).sort(
        (a, b) =>
          cinemaName(a).localeCompare(cinemaName(b)) ||
          ORDER[a.status] - ORDER[b.status],
      ),
    }))
    .filter((group) => group.plans.length > 0);

/**
 * What paying yearly really saves against the monthly plan on sale, to 0.1%. Zero when it saves
 * nothing, and null when there is nothing to compare.
 */
export const realDiscount = (
  {
    tier,
    interval,
    amount,
    currency,
    cinema,
  }: Pick<PlatformPlan, 'tier' | 'interval' | 'amount' | 'currency' | 'cinema'>,
  plans: PlatformPlan[],
): number | null => {
  const monthly = plans.find(
    (plan) =>
      plan.tier === tier &&
      plan.cinema?.id === cinema?.id &&
      plan.interval === 'monthly' &&
      plan.status === 'on_sale',
  );
  if (interval !== 'annually' || amount === null) return null;
  if (!monthly?.amount || monthly.currency !== currency) return null;
  const share = 1 - amount / (monthly.amount * 12);
  return Math.max(0, Math.round(share * 1000) / 1000);
};

/** The real discount, when the one on a plan's card says something else. */
export const discountMismatch = (
  plan: PlatformPlan,
  plans: PlatformPlan[],
): number | null => {
  if (!plan.discount || plan.status === 'retired') return null;
  const real = realDiscount(plan, plans);
  return real === null || real === plan.discount ? null : real;
};

export const planStatus = ({
  status,
  planCode,
}: PlatformPlan): { tone: Tone; label: string } => {
  if (status === 'retired') return { tone: 'over', label: 'Retired' };
  if (!planCode) return { tone: 'bad', label: 'Needs a Paystack code' };
  return status === 'on_sale'
    ? { tone: 'good', label: 'On sale' }
    : { tone: 'waiting', label: 'Hidden' };
};

type KeysOf<T> = {
  [K in keyof PlanEntitlements]: PlanEntitlements[K] extends T ? K : never;
}[keyof PlanEntitlements];
type CountKey = KeysOf<number>;
type FeatureKey = KeysOf<boolean>;

/** The API takes at least 1 of everything, except where a lower or upper end is given. */
export const COUNTS: {
  key: CountKey;
  label: string;
  min?: number;
  max?: number;
}[] = [
  { key: 'tickets.monthly', label: 'Live tickets a month' },
  {
    key: 'tickets.hard_stop_pct',
    label: 'Extra tickets before sales stop, %',
    min: 0,
    max: 100,
  },
  { key: 'locations.max', label: 'Locations' },
  { key: 'screens.max', label: 'Screens' },
  { key: 'members.max', label: 'People' },
  { key: 'reports.history_days', label: 'Days of reports' },
  { key: 'activity_logs.retention_days', label: 'Days of activity' },
  { key: 'api_keys.live.max', label: 'Live API keys' },
  { key: 'webhook_endpoints.live.max', label: 'Live webhooks' },
  { key: 'api.rate_limit_per_sec', label: 'API requests a second' },
];
const COUNT_MAX = 10_000_000;

export const FEATURES: { key: FeatureKey; label: string }[] = [
  { key: 'reports.export', label: 'Reports to download' },
  { key: 'email.branding', label: 'Email branding and social links' },
  { key: 'tmdb_import', label: 'Movie imports from TMDB' },
];

/** Limits while they're being typed. */
export type LimitsDraft = Record<CountKey, string> &
  Record<FeatureKey, boolean>;

export const draftOf = (limits: PlanEntitlements): LimitsDraft =>
  ({
    ...limits,
    ...Object.fromEntries(COUNTS.map(({ key }) => [key, String(limits[key])])),
  }) as unknown as LimitsDraft;

/** The limits, or what's wrong with each field. */
export const parseLimits = (
  draft: LimitsDraft,
): {
  limits: PlanEntitlements | null;
  errors: Partial<Record<CountKey, string>>;
} => {
  const errors: Partial<Record<CountKey, string>> = {};
  const counts = COUNTS.map(({ key, min = 1, max = COUNT_MAX }) => {
    const plain = draft[key].replaceAll(',', '').trim();
    const count = Number(plain);
    if (!/^\d+$/.test(plain) || count < min || count > max) {
      errors[key] =
        max === COUNT_MAX
          ? 'Enter a whole number, 1 or more'
          : `Enter a whole number from ${min} to ${max}`;
    }
    return [key, count];
  });
  return {
    limits: Object.keys(errors).length
      ? null
      : { ...draft, ...Object.fromEntries(counts) },
    errors,
  };
};
