import { describe, expect, it } from 'vitest';
import {
  byTier,
  discountInput,
  discountMismatch,
  draftOf,
  parseDiscount,
  parseLimits,
  planStatus,
  subscribedText,
  realDiscount,
} from './platform-plans';
import type { PlanEntitlements, PlatformPlan } from './types';

const LIMITS = {
  'locations.max': 3,
  'screens.max': 15,
  'members.max': 5,
  'api_keys.live.max': 2,
  'webhook_endpoints.live.max': 1,
  'reports.export': false,
  'email.branding': false,
  tmdb_import: true,
  'reports.history_days': 90,
  'tickets.monthly': 5_000,
  'api.rate_limit_per_sec': 10,
  'activity_logs.retention_days': 30,
  'tickets.hard_stop_pct': 8,
} satisfies PlanEntitlements;

const plan = (overrides: Partial<PlatformPlan>): PlatformPlan => ({
  id: 'a',
  name: 'Basic monthly',
  tier: 'basic',
  interval: 'monthly',
  amount: 7_500_000,
  currency: 'NGN',
  discount: null,
  entitlements: LIMITS,
  planCode: 'PLN_a',
  status: 'on_sale',
  cinema: null,
  subscribers: 0,
  syncedAt: null,
  ...overrides,
});
const yearly = (overrides: Partial<PlatformPlan> = {}) =>
  plan({
    id: 'b',
    interval: 'annually',
    amount: 76_500_000,
    discount: 0.15,
    ...overrides,
  });

describe('discounts', () => {
  it('compares the yearly price with twelve monthly ones', () => {
    expect(realDiscount(yearly(), [plan({})])).toBe(0.15);
    expect(realDiscount(yearly({ amount: 95_000_000 }), [plan({})])).toBe(0);
    expect(realDiscount(plan({}), [plan({})])).toBeNull();
  });

  it('compares only with the same tier, currency and what’s on sale', () => {
    for (const other of [
      { tier: 'pro' },
      { currency: 'USD' },
      { status: 'hidden' },
      { amount: null },
    ] satisfies Partial<PlatformPlan>[]) {
      expect(realDiscount(yearly(), [plan(other)])).toBeNull();
    }
  });

  it('warns only when the card says something else', () => {
    const plans = [plan({})];
    expect(discountMismatch(yearly(), plans)).toBeNull();
    expect(discountMismatch(yearly({ amount: 81_000_000 }), plans)).toBe(0.1);
    expect(discountMismatch(yearly({ amount: 90_000_000 }), plans)).toBe(0);
    expect(discountMismatch(yearly({ discount: null }), plans)).toBeNull();
    expect(
      discountMismatch(yearly({ discount: 0.2, status: 'retired' }), plans),
    ).toBeNull();
  });

  it('reads what people type', () => {
    expect(parseDiscount('15')).toBe(0.15);
    expect(parseDiscount(' 12.5% ')).toBe(0.125);
    expect(parseDiscount('')).toBeNull();
    for (const text of ['0', '100', '-5', '12.55', 'ten']) {
      expect(parseDiscount(text)).toBeUndefined();
    }
    for (const share of [0.07, 0.145, 0.15, 0.999]) {
      expect(parseDiscount(discountInput(share))).toBe(share);
    }
  });
});

describe('limits', () => {
  it('come back the same when nothing is changed', () => {
    expect(parseLimits(draftOf(LIMITS))).toEqual({
      limits: LIMITS,
      errors: {},
    });
  });

  it('take commas, and point at the fields that are wrong', () => {
    const draft = { ...draftOf(LIMITS), 'tickets.monthly': '12,000' };
    expect(parseLimits(draft).limits?.['tickets.monthly']).toBe(12_000);
    const { limits, errors } = parseLimits({
      ...draft,
      'locations.max': '0',
      'screens.max': '',
      'tickets.hard_stop_pct': '101',
    });
    expect(limits).toBeNull();
    expect(Object.keys(errors).sort()).toEqual([
      'locations.max',
      'screens.max',
      'tickets.hard_stop_pct',
    ]);
  });
});

describe('the list', () => {
  it('puts what’s on sale first, monthly before yearly', () => {
    const plans = [
      plan({ id: 'old', status: 'retired' }),
      yearly(),
      plan({}),
      plan({ id: 'pro', tier: 'pro' }),
    ];
    expect(
      byTier(plans).map((group) => group.plans.map(({ id }) => id)),
    ).toEqual([['a', 'b', 'old'], ['pro']]);
  });

  it('counts the cinemas on a plan', () => {
    const count = (subscribers: number) =>
      subscribedText({ subscribers, cinema: null });
    expect([0, 1, 6].map(count)).toEqual([
      'No cinemas are subscribed',
      '1 cinema is subscribed',
      '6 cinemas are subscribed',
    ]);
  });

  it('says when a plan still needs its code', () => {
    expect(planStatus(plan({ planCode: null })).label).toBe(
      'Needs a Paystack code',
    );
    expect(planStatus(plan({})).label).toBe('On sale');
  });
});

describe('Enterprise plans', () => {
  const [palm, harbour] = ['Palm', 'Harbour'].map((name) => ({
    id: name,
    name,
    slug: name,
  }));
  const forCinema = (overrides: Partial<PlatformPlan>) =>
    plan({ tier: 'enterprise', cinema: palm, ...overrides });

  it('go by cinema, with what’s on sale first', () => {
    const [group] = byTier([
      forCinema({ id: 'old', status: 'hidden' }),
      forCinema({ id: 'new' }),
      forCinema({ id: 'harbour', cinema: harbour, status: 'retired' }),
    ]);
    expect(group.plans.map(({ id }) => id)).toEqual(['harbour', 'new', 'old']);
  });

  it('are only compared with the same cinema’s monthly price', () => {
    const monthly = forCinema({});
    const yearlyFor = (cinema: typeof palm) =>
      forCinema({ interval: 'annually', amount: 76_500_000, cinema });
    expect(realDiscount(yearlyFor(palm), [monthly])).toBe(0.15);
    expect(realDiscount(yearlyFor(harbour), [monthly])).toBeNull();
  });

  it('say whether their cinema is subscribed', () => {
    expect(subscribedText(forCinema({ subscribers: 1 }))).toBe(
      'Palm is subscribed',
    );
    expect(subscribedText(forCinema({}))).toBe('Palm isn’t subscribed');
  });
});
