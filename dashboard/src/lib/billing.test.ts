import { describe, expect, it } from 'vitest';
import {
  billingAlert,
  blockedMove,
  moveTo,
  plansFor,
  replacementOf,
  discountTag,
  punchCard,
  ticketsResetOn,
  toRemove,
  yearlySaving,
} from './billing';
import type {
  BillingOverview,
  Entitlements,
  Plan,
  PlanUsage,
  Subscription,
} from './types';

const plan = (
  tier: Plan['tier'],
  interval: Plan['interval'],
  amount: number | null = null,
) => ({ id: `${tier}-${interval}`, tier, interval, amount }) as Plan;

const subscription = (changes: Partial<Subscription> = {}): Subscription => ({
  id: 'sub',
  status: 'active',
  plan: plan('basic', 'annually'),
  currentPeriodStart: '2026-12-01T09:00:00.000Z',
  currentPeriodEnd: '2027-01-01T09:00:00.000Z',
  nextPaymentDate: '2027-01-01T09:00:00.000Z',
  graceEndsAt: null,
  startedAt: '2026-12-01T09:00:00.000Z',
  cancelAtPeriodEnd: false,
  pendingPlanId: null,
  isDiscontinued: false,
  ...changes,
});

describe('changing plans', () => {
  it('ranks by tier first, then yearly over monthly', () => {
    const current = subscription();
    const move = (tier: Plan['tier'], interval: Plan['interval']) =>
      moveTo(plan(tier, interval), current);
    expect(move('basic', 'monthly')).toBe('downgrade');
    expect(move('basic', 'annually')).toBe('current');
    expect(move('pro', 'monthly')).toBe('upgrade');
  });

  it('switches a discontinued plan to the one that replaced it', () => {
    const next = { ...plan('basic', 'annually'), id: 'next' };
    const old = subscription({ isDiscontinued: true });
    expect(moveTo(next, old)).toBe('switch');
    expect(moveTo(plan('pro', 'monthly'), old)).toBe('upgrade');
    const overview = (changes: Partial<Subscription>) =>
      ({
        plans: [plan('basic', 'monthly'), next],
        subscription: { ...old, ...changes },
      }) as BillingOverview;
    expect(replacementOf(overview({}))).toBe(next);
    expect(replacementOf(overview({ status: 'cancelled' }))).toBe(next);
    expect(replacementOf(overview({ pendingPlanId: 'next' }))).toBeUndefined();
    expect(replacementOf(overview({ isDiscontinued: false }))).toBeUndefined();
  });

  it('switches a renewing plan to its new price, once it’s paid for', () => {
    const current = subscription({ plan: plan('enterprise', 'monthly') });
    const next = { ...plan('enterprise', 'monthly'), id: 'next' };
    expect(moveTo(next, current)).toBe('switch');
    expect(blockedMove('switch', current)).toBeNull();
    expect(blockedMove('switch', { ...current, status: 'past_due' })).toMatch(
      /Pay/,
    );
    expect(
      blockedMove('switch', { ...current, pendingPlanId: 'next' }),
    ).toMatch(/on its way/);
  });

  it('keeps an Enterprise plan in view at either interval', () => {
    const ids = (plans: Plan[], interval: Plan['interval']) =>
      plansFor(plans, interval).map(({ id }) => id);
    const everyone = [plan('pro', 'monthly'), plan('pro', 'annually')];
    const one = [...everyone, plan('enterprise', 'annually')];
    expect(ids(one, 'monthly')).toEqual(['enterprise-annually', 'pro-monthly']);
    const both = [...one, plan('enterprise', 'monthly')];
    expect(ids(both, 'monthly')).toEqual(['enterprise-monthly', 'pro-monthly']);
  });

  it('starts over once a plan has stopped', () => {
    const ended = subscription({ status: 'cancelled' });
    expect(moveTo(ended.plan, ended)).toBe('subscribe');
    expect(moveTo(ended.plan, null)).toBe('subscribe');
  });

  it('holds a downgrade back while something else is under way', () => {
    expect(blockedMove('downgrade', subscription())).toBeNull();
    const ending = subscription({ cancelAtPeriodEnd: true });
    expect(blockedMove('downgrade', ending)).toMatch(/once your plan ends/);
    expect(blockedMove('upgrade', ending)).toBeNull();
    expect(
      blockedMove('downgrade', subscription({ status: 'past_due' })),
    ).toMatch(/Pay/);
  });

  it('lists what has to go first', () => {
    const usage = {
      locations: 5,
      screens: 16,
      staff: { members: 4, pendingInvites: 1 },
      liveApiKeys: 0,
      liveWebhookEndpoints: 1,
    } as PlanUsage;
    const limits = {
      'locations.max': 3,
      'screens.max': 15,
      'members.max': 5,
      'api_keys.live.max': 2,
      'webhook_endpoints.live.max': 1,
    } as Entitlements;
    expect(toRemove(usage, limits).map(({ text }) => text)).toEqual([
      'Archive 2 locations',
      'Archive 1 screen',
    ]);
  });

  it('tags yearly plans that have a discount', () => {
    const tag = (interval: Plan['interval'], discount: number | null) =>
      discountTag({ ...plan('pro', interval), discount });
    expect(tag('annually', 0.15)).toBe('Save 15% when you pay yearly');
    expect(tag('annually', 0.125)).toBe('Save 12.5% when you pay yearly');
    expect(tag('annually', 1)).toBe('Save 100% when you pay yearly');
    expect(tag('annually', null)).toBeNull();
    expect(tag('monthly', 0.15)).toBeNull();
  });

  it('works out what a year saves', () => {
    const plans = [plan('pro', 'monthly', 100), plan('pro', 'annually', 1000)];
    expect(yearlySaving(plans, 'pro')).toBe(200);
    expect(yearlySaving(plans, 'basic')).toBeNull();
  });
});

describe('the paid period', () => {
  it('punches a hole a day, and never past the end', () => {
    const at = (date: string) => punchCard(subscription(), new Date(date));
    const monthly = subscription({ plan: plan('pro', 'monthly') });
    expect(punchCard(monthly, new Date('2026-12-11T10:00:00Z'))).toEqual({
      holes: 31,
      punched: 10,
      daysLeft: 21,
    });
    expect(at('2027-02-01T00:00:00Z')).toMatchObject({
      holes: 12,
      punched: 12,
      daysLeft: 0,
    });
  });

  it('restarts the ticket count on the last day of a short month', () => {
    const tickets = {
      used: 0,
      limit: 1,
      hardStop: 1,
      periodStart: '2027-01-31T00:00:00.000Z',
    };
    expect(ticketsResetOn(tickets, '2026-10-31T00:00:00.000Z')).toBe(
      '2027-02-28T00:00:00.000Z',
    );
  });
});

describe('billingAlert', () => {
  const alertFor = (used: number, changes?: Partial<Subscription>) =>
    billingAlert({
      subscription: subscription(changes),
      usage: {
        tickets: {
          used,
          limit: 5000,
          hardStop: 5400,
          periodStart: '2026-12-01T09:00:00.000Z',
        },
      },
    } as BillingOverview);

  it('warns from 80% of the tickets, and again past each limit', () => {
    expect(alertFor(3999)).toBeNull();
    expect(alertFor(4000)).toMatchObject({ isUrgent: false });
    expect(alertFor(5000)?.body).toMatch('Sales stop at 5,400');
    expect(alertFor(5400)?.title).toMatch('have stopped');
  });

  it('asks for a missed payment before anything else', () => {
    expect(
      alertFor(5400, {
        status: 'past_due',
        graceEndsAt: '2026-12-20T09:00:00.000Z',
      }),
    ).toMatchObject({ needsPayment: true });
    expect(alertFor(0, { status: 'suspended' })?.title).toBe(
      'Live sales are off',
    );
    expect(alertFor(0, { status: 'active' })).toBeNull();
  });
});
