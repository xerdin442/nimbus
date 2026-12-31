import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/lib/api';
import { request, setAccessToken } from '@/lib/api-client';
import type { BillingSample } from './billing';
import { DEMO_USERS } from './data';
import { resetMockData } from './server';

const show = (sample: BillingSample) =>
  request('/demo/billing', { method: 'POST', body: { sample } });
const code = (value: string) => ({ code: value });

beforeEach(async () => {
  vi.stubGlobal('location', { pathname: '/demo' });
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-16T12:00:00Z') });
  resetMockData();
  setAccessToken(null);
  await api.auth.login({ email: DEMO_USERS.owner, password: 'anything' });
});
afterEach(() => vi.useRealTimers());

describe('mock billing', () => {
  it('starts a plan once Paystack says it was paid', async () => {
    await show('none');
    const choice = { planId: 'plan-basic-monthly' };
    await expect(api.billing.subscribe(choice)).rejects.toMatchObject(
      code('billing_email_required'),
    );
    const { authorizationUrl } = await api.billing.subscribe({
      ...choice,
      billingEmail: 'money@lagoon.example',
    });
    expect(authorizationUrl).toMatch(/^\/demo\/billing\?reference=/);
    expect((await api.billing.get()).subscription).toBeNull();

    vi.setSystemTime(Date.now() + 5000);
    const { subscription, billingEmail } = await api.billing.get();
    expect(subscription).toMatchObject({
      status: 'active',
      plan: { id: choice.planId },
    });
    expect(billingEmail).toBe('money@lagoon.example');
    await expect(api.billing.subscribe(choice)).rejects.toMatchObject(
      code('subscription_exists'),
    );
  });

  it('moves to a smaller plan at the end of the month, once the cinema fits it', async () => {
    for (const name of ['Ikeja', 'Yaba']) {
      await api.locations.create({
        name,
        address: '1 Allen Avenue',
        city: 'Lagos',
        timezone: 'Africa/Lagos',
      });
    }
    await expect(
      api.billing.downgrade('plan-basic-monthly'),
    ).rejects.toMatchObject(code('downgrade_blocked'));

    const [extra] = await api.locations.list();
    await api.locations.setArchived(extra.id, true);
    const { startsAt } = await api.billing.downgrade('plan-basic-monthly');
    const before = await api.billing.get();
    expect(before.subscription?.plan.tier).toBe('pro');
    expect(before.entitlements).toMatchObject({
      'locations.max': 3,
      'tickets.monthly': 50_000,
      'reports.export': true,
    });

    vi.setSystemTime(Date.parse(startsAt) + 1000);
    const after = await api.billing.get();
    expect(after.subscription).toMatchObject({
      status: 'active',
      pendingPlanId: null,
      plan: { tier: 'basic' },
    });
  });

  it('keeps a cancelled plan until its last day', async () => {
    await api.billing.cancel();
    const { subscription } = await api.billing.get();
    expect(subscription).toMatchObject({
      status: 'active',
      cancelAtPeriodEnd: true,
    });
    vi.setSystemTime(Date.parse(subscription!.currentPeriodEnd!) + 1000);
    expect((await api.billing.get()).subscription?.status).toBe('cancelled');
  });

  it('opens sales again once a missed payment is made', async () => {
    await expect(api.billing.payNow()).rejects.toMatchObject(
      code('subscription_current'),
    );
    await show('suspended');
    await api.billing.payNow();
    vi.setSystemTime(Date.now() + 5000);
    expect((await api.billing.get()).subscription?.status).toBe('active');
  });

  it('switches a discontinued plan at renewal, or lets it end', async () => {
    await show('discontinued');
    const old = (await api.billing.get()).subscription!;
    expect(old).toMatchObject({ status: 'active', isDiscontinued: true });
    const { startsAt } = await api.billing.switchPlan();
    expect(startsAt).toBe(old.currentPeriodEnd);
    vi.setSystemTime(Date.parse(startsAt) + 1000);
    expect((await api.billing.get()).subscription).toMatchObject({
      status: 'active',
      isDiscontinued: false,
      plan: { id: 'plan-basic-monthly' },
    });
    await expect(api.billing.switchPlan()).rejects.toMatchObject(
      code('plan_not_available'),
    );

    await show('discontinued');
    vi.setSystemTime(Date.now() + 31 * 24 * 60 * 60_000);
    expect((await api.billing.get()).subscription?.status).toBe('cancelled');
  });

  it('moves an Enterprise cinema to its new price at renewal', async () => {
    await show('enterprise');
    const { plans, subscription } = await api.billing.get();
    expect(
      plans.filter(({ tier }) => tier === 'enterprise').map(({ id }) => id),
    ).toEqual(['plan-enterprise-lagoon']);
    expect(subscription?.isDiscontinued).toBe(false);
    const { startsAt } = await api.billing.switchPlan();
    vi.setSystemTime(Date.parse(startsAt) + 1000);
    expect((await api.billing.get()).subscription).toMatchObject({
      status: 'active',
      plan: { id: 'plan-enterprise-lagoon' },
    });
  });

  it('refuses another cinema’s Enterprise plan', async () => {
    await expect(
      api.billing.upgrade({ planId: 'plan-enterprise-harbour' }),
    ).rejects.toMatchObject({ status: 404 });
  });

  it('is for owners only', async () => {
    await api.auth.login({ email: DEMO_USERS.manager, password: 'anything' });
    await expect(api.billing.get()).rejects.toMatchObject({ status: 403 });
  });
});
