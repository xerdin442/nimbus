import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/lib/api';
import { request, setAccessToken } from '@/lib/api-client';
import { platformApi } from '@/lib/platform-api';
import { DEMO_USERS } from './data';
import { DEMO_ADMINS } from './platform';
import { resetMockData } from './server';

const DAY_MS = 24 * 60 * 60_000;
const inDays = (days: number) =>
  new Date(Date.now() + days * DAY_MS).toISOString();
const LAGOON = 'org-lagoon';
const PALM = 'org-palm-grove-cinema';
const SUNBIRD = 'org-sunbird-screens';

const enter = async (email: string) => {
  await platformApi.requestCode(email);
  const { code } = await request<{ code: string }>(
    `/demo/platform/code?email=${email}`,
    { auth: false },
  );
  await platformApi.signIn(email, code);
};
const lastLog = async () => (await platformApi.logs(1)).data[0];

beforeEach(async () => {
  vi.stubGlobal('location', { pathname: '/demo' });
  vi.stubGlobal('fetch', () => {
    throw new Error('The mock must never use the network');
  });
  resetMockData();
  setAccessToken(null);
  await enter(DEMO_ADMINS.superAdmin);
});

describe('mock platform cinemas', () => {
  it('lists every cinema once, unpaid ones first', async () => {
    const first = await platformApi.cinemas('');
    const second = await platformApi.cinemas('', 2);
    const all = [...first.data, ...second.data];
    expect(new Set(all.map(({ id }) => id)).size).toBe(first.meta.total);
    expect(all.slice(0, 2).map(({ id }) => id)).toEqual([PALM, SUNBIRD]);
    expect(first.meta.hasNextPage).toBe(true);
  });

  it('has as many subscribers on the plans as in the list', async () => {
    const pages = await Promise.all(
      [1, 2].map((page) => platformApi.cinemas('', page)),
    );
    const subscribed = pages
      .flatMap(({ data }) => data)
      .filter(({ subscription }) =>
        subscription ? subscription.status !== 'cancelled' : false,
      );
    const plans = await platformApi.plans();
    expect(plans.reduce((sum, plan) => sum + plan.subscribers, 0)).toBe(
      subscribed.length,
    );
  });

  it('puts custom limits on top of the plan for the cinema itself', async () => {
    await platformApi.setLimits({
      id: LAGOON,
      limits: { 'locations.max': 40 },
      reason: 'Opening more sites',
    });
    await expect(lastLog()).resolves.toMatchObject({
      action: 'cinema.limits_changed',
      details: { reason: 'Opening more sites' },
    });

    await api.auth.login({ email: DEMO_USERS.owner, password: 'demo' });
    const { entitlements, plans } = await api.billing.get();
    expect(entitlements['locations.max']).toBe(40);
    expect(entitlements['screens.max']).toBe(50);
    expect(
      plans.every((plan) => plan.entitlements['locations.max'] === 40),
    ).toBe(true);

    await platformApi.setLimits({ id: LAGOON, limits: {}, reason: 'Done' });
    expect((await platformApi.cinema(LAGOON)).customLimits).toEqual([]);
  });

  it('gives more time to pay, and only to those who owe', async () => {
    const until = inDays(7);
    const { subscription } = await platformApi.extendPaymentDeadline({
      id: SUNBIRD,
      until,
    });
    expect(subscription).toMatchObject({
      status: 'past_due',
      graceEndsAt: until,
    });
    await expect(
      platformApi.extendPaymentDeadline({ id: SUNBIRD, until: inDays(3) }),
    ).rejects.toMatchObject({ code: 'grace_already_longer' });
    await expect(
      platformApi.extendPaymentDeadline({ id: LAGOON, until }),
    ).rejects.toMatchObject({ code: 'subscription_current' });
    await expect(
      platformApi.extendPaymentDeadline({ id: PALM, until: inDays(31) }),
    ).rejects.toMatchObject({ status: 400 });
  });

  it('lets other admins look, but not change anything', async () => {
    await enter(DEMO_ADMINS.admin);
    await platformApi.cinema(PALM);
    for (const change of [
      platformApi.setLimits({ id: PALM, limits: {}, reason: 'No' }),
      platformApi.extendPaymentDeadline({ id: PALM, until: inDays(5) }),
    ]) {
      await expect(change).rejects.toMatchObject({ code: 'super_admin_only' });
    }
  });
});
