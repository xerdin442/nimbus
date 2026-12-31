import { beforeEach, describe, expect, it, vi } from 'vitest';
import { request, setAccessToken } from '@/lib/api-client';
import { platformApi } from '@/lib/platform-api';
import type { NewPlan } from '@/lib/types';
import { DEMO_ADMINS } from './platform';
import { resetMockData } from './server';

const DUNE = 'org-dune-street-cinema';
const EASTGATE = 'org-eastgate-screens';

const enter = async (email: string) => {
  await platformApi.requestCode(email);
  const { code } = await request<{ code: string }>(
    `/demo/platform/code?email=${email}`,
    { auth: false },
  );
  await platformApi.signIn(email, code);
};
const waiting = async () =>
  (await platformApi.payments(1)).data.map(({ id }) => id);
const statusOf = async (id: string) =>
  (await platformApi.cinema(id)).subscription?.status;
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

describe('mock platform payments', () => {
  it('matches everything from one customer, which starts the plan', async () => {
    const cinema = await platformApi.cinema(DUNE);
    expect(cinema.subscription).toBeNull();
    await expect(
      platformApi.matchPayment({ id: 'payment-dune-start', cinema }),
    ).resolves.toEqual({ matched: 2, failed: 0 });

    expect(await statusOf(DUNE)).toBe('active');
    expect(await waiting()).toEqual(['payment-eastgate', 'payment-popcorn']);
    await expect(lastLog()).resolves.toMatchObject({
      action: 'payment.matched',
      target: 'Dune Street Cinema',
    });
  });

  it('goes through once its plan has been added', async () => {
    const retry = () => platformApi.retryPayment('payment-eastgate');
    await expect(retry()).rejects.toMatchObject({
      code: 'payment_failed_again',
    });

    const [{ entitlements }] = await platformApi.plans();
    await platformApi.addPlan({
      planCode: 'PLN_demo_monthly_2027',
      tier: 'pro',
      entitlements,
    } as NewPlan);
    await retry();
    expect(await statusOf(EASTGATE)).toBe('active');
    expect(await waiting()).not.toContain('payment-eastgate');
  });

  it('keeps an unknown plan’s payment after matching it, with the reason', async () => {
    const cinema = await platformApi.cinema(DUNE);
    await expect(
      platformApi.matchPayment({ id: 'payment-popcorn', cinema }),
    ).resolves.toEqual({ matched: 1, failed: 1 });
    const { data } = await platformApi.payments(1);
    expect(data.at(-1)).toMatchObject({
      cinema: { id: DUNE },
      error: expect.stringContaining('PLN_popcorn_club') as string,
    });
  });

  it('lets other admins look, but not change anything', async () => {
    await platformApi.ignorePayment('payment-popcorn');
    await expect(lastLog()).resolves.toMatchObject({
      action: 'payment.ignored',
      target: 'orders@popcornclub.example',
    });

    await enter(DEMO_ADMINS.admin);
    expect(await waiting()).toHaveLength(3);
    const cinema = await platformApi.cinema(DUNE);
    for (const change of [
      platformApi.matchPayment({ id: 'payment-dune-start', cinema }),
      platformApi.retryPayment('payment-eastgate'),
      platformApi.ignorePayment('payment-eastgate'),
    ]) {
      await expect(change).rejects.toMatchObject({ code: 'super_admin_only' });
    }
  });
});
