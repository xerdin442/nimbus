import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/lib/api';
import { request, setAccessToken } from '@/lib/api-client';
import { platformApi } from '@/lib/platform-api';
import { discountMismatch } from '@/lib/platform-plans';
import { DEMO_USERS } from './data';
import { DEMO_ADMINS } from './platform';
import { resetMockData } from './server';

const planOf = async (id: string) =>
  (await platformApi.plans()).find((plan) => plan.id === id)!;
const lastLog = async () => (await platformApi.logs(1)).data[0];
beforeEach(async () => {
  vi.stubEnv('NEXT_PUBLIC_MOCK_API', 'true');
  vi.stubGlobal('fetch', () => {
    throw new Error('The mock must never use the network');
  });
  resetMockData();
  setAccessToken(null);

  const email = DEMO_ADMINS.admin;
  await platformApi.requestCode(email);
  const { code } = await request<{ code: string }>(
    `/demo/platform/code?email=${email}`,
    { auth: false },
  );
  await platformApi.signIn(email, code);
});

describe('mock platform plans', () => {
  it('adds a plan that cinemas only see once it’s on sale', async () => {
    const found = await platformApi.lookupPlan('PLN_demo_yearly_2027');
    expect(found.interval).toBe('annually');
    const { entitlements } = await planOf('plan-pro-annually');
    const added = await platformApi.addPlan({
      planCode: found.planCode,
      tier: 'pro',
      entitlements,
    });
    expect(added.status).toBe('hidden');
    await expect(
      platformApi.changePlan({ id: added.id, status: 'on_sale' }),
    ).rejects.toMatchObject({ code: 'plan_already_on_sale' });

    await platformApi.changePlan({
      id: 'plan-pro-annually',
      status: 'retired',
    });
    await platformApi.changePlan({ id: added.id, status: 'on_sale' });

    await api.auth.login({ email: DEMO_USERS.owner, password: 'demo' });
    const { plans } = await api.billing.get();
    expect(plans).toHaveLength(4);
    expect(plans.map(({ id }) => id)).toContain(added.id);
    expect(plans[0]).not.toHaveProperty('planCode');
  });

  it('turns down codes that are unknown or taken', async () => {
    await expect(platformApi.lookupPlan('PLN_missing')).rejects.toMatchObject({
      code: 'plan_code_not_found',
    });
    await expect(
      platformApi.lookupPlan('PLN_demo_pro_monthly'),
    ).rejects.toMatchObject({ details: { name: 'Pro monthly' } });
  });

  it('counts the demo’s cinema, and locks a plan that’s in use', async () => {
    const plan = await planOf('plan-pro-monthly');
    expect(plan.subscribers).toBe(4);
    await expect(
      platformApi.changePlan({
        id: plan.id,
        entitlements: { ...plan.entitlements, 'locations.max': 1 },
      }),
    ).rejects.toMatchObject({ code: 'plan_has_subscribers' });
  });

  it('finds a discount that no longer matches after a price change', async () => {
    const mismatch = async () => {
      const plans = await platformApi.plans();
      const plan = plans.find(({ id }) => id === 'plan-pro-annually')!;
      return discountMismatch(plan, plans);
    };
    await expect(mismatch()).resolves.toBeNull();
    await expect(platformApi.refreshPrices()).resolves.toMatchObject({
      changed: 1,
    });
    await expect(mismatch()).resolves.toBe(0.1);
    await platformApi.changePlan({ id: 'plan-pro-annually', discount: 0.1 });
    await expect(mismatch()).resolves.toBeNull();
    await expect(lastLog()).resolves.toMatchObject({
      action: 'plan.discount_changed',
      details: { from: 0.15, to: 0.1 },
    });
  });
});
