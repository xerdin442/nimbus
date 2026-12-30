import { randomUUID } from 'crypto';
import type { RedisClientType } from 'redis';
import { EntitlementsService } from '@src/entitlements/entitlements.service';
import {
  BASIC_ENTITLEMENTS,
  PRO_ENTITLEMENTS,
} from '@src/entitlements/entitlements.constants';
import { REDIS_CLIENT } from '@src/common/cache';
import type {
  Database,
  PlatformPlanView,
  Transaction,
} from '@src/common/types';
import { DbService } from '@src/db/db.service';
import { subscriptions } from '@src/db/schema';
import { useE2eApp } from './utils/e2e-app';
import { resetPlans } from './utils/test-db';

const SUPER_ADMIN = 'super@nimbus.test';
const LIMITS = { ...PRO_ENTITLEMENTS, 'locations.max': 12 };

describe('Platform plans (e2e)', () => {
  const { ctx, http, signup, dash, paystack } = useE2eApp();
  let cookie: string;

  const signIn = async (email = SUPER_ADMIN) => {
    const redis = ctx.app.get<RedisClientType>(REDIS_CLIENT);
    await redis.del(`platform:code:${email}`);
    ctx.platformMail.mockClear();
    await http().post('/platform/auth/code').send({ email });
    const [[, { text }]] = ctx.platformMail.mock.calls as [
      [string, { text: string }],
    ];
    const res = await http()
      .post('/platform/auth/sign-in')
      .send({ email, code: /\b\d{6}\b/.exec(text)![0] })
      .expect(204);
    return (res.headers['set-cookie'] as unknown as string[])[0].split(';')[0];
  };

  const send = (method: 'get' | 'post' | 'patch', path = '', body?: object) =>
    http()[method](`/platform/plans${path}`).set('cookie', cookie).send(body);
  const list = async () =>
    (await send('get').expect(200)).body.data as PlatformPlanView[];
  const planOf = async (key: string) =>
    (await list()).find((plan) => plan.key === key)!;
  const change = async (key: string, body: object) =>
    send('patch', `/${(await planOf(key)).id}`, body);
  const add = (planCode: string, body: object = {}) =>
    send('post', '', { planCode, tier: 'pro', entitlements: LIMITS, ...body });
  const errorOf = (res: { body: { error: { code: string } } }) =>
    res.body.error.code;
  const latestLog = async () =>
    (
      await http()
        .get('/platform/logs?limit=1')
        .set('cookie', cookie)
        .expect(200)
    ).body.data[0] as object;

  const subscribe = async (key: string, status = 'active') => {
    const session = await signup();
    await ctx.ownerPool.query(
      `insert into subscriptions (organization_id, plan_id, status)
       select $1, id, $3 from plans where key = $2`,
      [session.orgId, key, status],
    );
    await ctx.app.get(EntitlementsService).clear(session.orgId);
    return session;
  };

  beforeAll(async () => {
    cookie = await signIn();
  });
  afterEach(async () => {
    paystack.plans.clear();
    paystack.revokedKeys.clear();
    await ctx.ownerPool.query('truncate table subscriptions cascade');
    await resetPlans(ctx.ownerPool);
  });

  it('is only for platform admins', async () => {
    const owner = await signup();
    await http()
      .get('/platform/plans')
      .set('authorization', `Bearer ${owner.accessToken}`)
      .expect(401);
  });

  it('lets other admins look and refresh, but not add or change', async () => {
    const email = 'plans-viewer@nimbus.test';
    await http()
      .post('/platform/admins')
      .set('cookie', cookie)
      .send({ email })
      .expect(201);
    const { id } = await planOf('pro_annual');
    const superAdmin = cookie;
    cookie = await signIn(email);
    try {
      await send('get').expect(200);
      await send('post', '/refresh').expect(200);
      for (const res of [
        await add('PLN_new'),
        await send('patch', `/${id}`, { discount: 0.2 }),
      ]) {
        expect(res.status).toBe(403);
        expect(errorOf(res)).toBe('super_admin_only');
      }
    } finally {
      cookie = superAdmin;
    }
  });

  describe('adding a plan', () => {
    it('takes the name, price and interval from Paystack, and stays hidden', async () => {
      paystack.plans.set('PLN_new_annual', { amount: 9_000_000 });
      const lookup = await send('post', '/lookup', {
        planCode: 'PLN_new_annual',
      }).expect(200);
      expect(lookup.body.data).toEqual({
        name: 'PLN new annual',
        planCode: 'PLN_new_annual',
        amount: 9_000_000,
        interval: 'annually',
        currency: 'NGN',
      });

      const res = await add('PLN_new_annual', { discount: 0.1 }).expect(201);
      expect(res.body.data).toMatchObject({
        name: 'PLN new annual',
        tier: 'pro',
        interval: 'annually',
        amount: 9_000_000,
        discount: 0.1,
        status: 'hidden',
        subscribers: 0,
        entitlements: LIMITS,
      });
      expect(await latestLog()).toMatchObject({
        action: 'plan.added',
        actorEmail: SUPER_ADMIN,
        target: 'PLN new annual',
      });

      // Owners don't see it, and can't buy it by its ID either.
      const owner = await signup();
      const billing = await dash('get', '/billing', owner).expect(200);
      expect(billing.body.data.plans).toHaveLength(4);
      await dash('post', '/billing/subscribe', owner)
        .send({ planId: res.body.data.id, billingEmail: 'a@example.com' })
        .expect(404);
    });

    it('turns down codes it can’t use', async () => {
      paystack.plans.set('PLN_missing', null);
      paystack.plans.set('PLN_weekly', { interval: 'weekly' });
      const codeOf = async (planCode: string) =>
        errorOf(await send('post', '/lookup', { planCode }));

      expect(await codeOf('PLN_missing')).toBe('plan_code_not_found');
      expect(await codeOf('PLN_weekly')).toBe('plan_interval_unsupported');
      expect(await codeOf('PLN_pro_annual_test')).toBe('plan_code_taken');
      await send('post', '/lookup', { planCode: '../transaction' }).expect(400);

      paystack.revokedKeys.add('sk_test_billing_good');
      expect(await codeOf('PLN_new')).toBe('billing_key_rejected');
    });

    it('needs every limit, and no discount on monthly plans', async () => {
      await add('PLN_new', {
        entitlements: { ...LIMITS, 'tickets.monthly': undefined },
      }).expect(400);
      await add('PLN_new', {
        entitlements: { ...LIMITS, 'locations.max': 0 },
      }).expect(400);
      expect(errorOf(await add('PLN_new', { discount: 0.1 }))).toBe(
        'discount_annual_only',
      );
    });
  });

  describe('changing a plan', () => {
    it('moves it to another code and records both', async () => {
      paystack.plans.set('PLN_replacement', { amount: 8_000_000 });
      await change('pro_monthly', { planCode: 'PLN_replacement' }).then((res) =>
        expect(res.body.data).toMatchObject({
          planCode: 'PLN_replacement',
          amount: 8_000_000,
        }),
      );
      expect(await latestLog()).toMatchObject({
        action: 'plan.code_changed',
        details: { from: 'PLN_pro_monthly_test', to: 'PLN_replacement' },
      });

      const wrong = await change('basic_monthly', {
        planCode: 'PLN_other_annual',
      });
      expect(errorOf(wrong)).toBe('plan_interval_mismatch');
    });

    it('sets and clears a discount, on annual plans only', async () => {
      await change('pro_annual', { discount: 0.15 }).then((res) =>
        expect(res.body.data.discount).toBe(0.15),
      );
      expect(await latestLog()).toMatchObject({
        action: 'plan.discount_changed',
        details: { from: null, to: 0.15 },
      });
      await change('pro_annual', { discount: null }).then((res) =>
        expect(res.body.data.discount).toBeNull(),
      );
      expect(errorOf(await change('pro_monthly', { discount: 0.15 }))).toBe(
        'discount_annual_only',
      );
    });

    it('records nothing when nothing changed', async () => {
      const before = await latestLog();
      const plan = await planOf('pro_annual');
      const res = await send('patch', `/${plan.id}`, {
        planCode: plan.planCode,
        discount: plan.discount,
        entitlements: PRO_ENTITLEMENTS,
        status: plan.status,
      });
      expect(res.status).toBe(200);
      expect(await latestLog()).toEqual(before);
    });

    it('locks the code and limits once a cinema is on it, but not the discount', async () => {
      await change('pro_annual', { entitlements: LIMITS }).then((res) =>
        expect(res.body.data.entitlements).toEqual(LIMITS),
      );

      await subscribe('pro_annual');
      await subscribe('pro_annual', 'suspended');
      await subscribe('pro_annual', 'cancelled');
      expect((await planOf('pro_annual')).subscribers).toBe(2);

      for (const body of [
        { entitlements: BASIC_ENTITLEMENTS },
        { planCode: 'PLN_other_annual' },
      ]) {
        const res = await change('pro_annual', body);
        expect(res.status).toBe(409);
        expect(res.body.error).toMatchObject({
          code: 'plan_has_subscribers',
          details: { subscribers: 2 },
        });
      }
      expect((await change('pro_annual', { discount: 0.2 })).status).toBe(200);
    });

    it('counts a cinema that is moving to the plan', async () => {
      const { orgId } = await subscribe('pro_monthly');
      await ctx.ownerPool.query(
        `update subscriptions set pending_plan_id = (select id from plans where key = 'basic_monthly')
         where organization_id = $1`,
        [orgId],
      );
      expect((await planOf('basic_monthly')).subscribers).toBe(1);
      expect((await planOf('pro_monthly')).subscribers).toBe(1);
    });
  });

  describe('selling a plan', () => {
    it('retires a plan without touching the cinemas on it', async () => {
      const owner = await subscribe('pro_monthly');
      await change('pro_monthly', { status: 'retired' }).then((res) =>
        expect(res.body.data.status).toBe('retired'),
      );

      const { body } = await dash('get', '/billing', owner).expect(200);
      expect(body.data.plans).toHaveLength(3);
      expect(body.data.subscription.plan.key).toBe('pro_monthly');
      expect(body.data.entitlements['locations.max']).toBe(10);

      const newcomer = await signup();
      const { id } = await planOf('pro_monthly');
      await dash('post', '/billing/subscribe', newcomer)
        .send({ planId: id, billingEmail: 'b@example.com' })
        .expect(404);

      const retiredAt = async () =>
        (
          await ctx.ownerPool.query<{ retired_at: Date | null }>(
            "select retired_at from plans where key = 'pro_monthly'",
          )
        ).rows[0].retired_at;
      expect(await retiredAt()).toBeInstanceOf(Date);
      await change('pro_monthly', { status: 'hidden' });
      expect(await latestLog()).toMatchObject({ action: 'plan.restored' });
      expect(await retiredAt()).toBeNull();
    });

    it('sells one plan per tier and interval', async () => {
      const added = await add('PLN_pro_new').expect(201);
      const { id } = added.body.data as PlatformPlanView;
      const refused = await send('patch', `/${id}`, { status: 'on_sale' });
      expect(errorOf(refused)).toBe('plan_already_on_sale');

      await change('pro_monthly', { status: 'retired' });
      await send('patch', `/${id}`, { status: 'on_sale' }).expect(200);
      expect(errorOf(await change('pro_monthly', { status: 'on_sale' }))).toBe(
        'plan_already_on_sale',
      );
    });

    it('lets one of two plans put on sale at once through', async () => {
      await change('pro_monthly', { status: 'hidden' });
      const ids = await Promise.all(
        ['PLN_first', 'PLN_second'].map(
          async (code) =>
            ((await add(code).expect(201)).body.data as PlatformPlanView).id,
        ),
      );
      const results = await Promise.all(
        ids.map((id) => send('patch', `/${id}`, { status: 'on_sale' })),
      );
      expect(results.map(({ status }) => status).sort()).toEqual([200, 409]);
    });

    it('needs a code first', async () => {
      await change('pro_monthly', { status: 'hidden' });
      await ctx.ownerPool.query(
        "update plans set plan_code = null where key = 'pro_monthly'",
      );
      expect(errorOf(await change('pro_monthly', { status: 'on_sale' }))).toBe(
        'plan_not_connected',
      );
    });
  });

  describe('Enterprise plans', () => {
    const addFor = async (code: string, organizationId?: string) =>
      add(code, { tier: 'enterprise', organizationId });

    it('finds cinemas by part of their name', async () => {
      const { orgId } = await signup();
      await ctx.ownerPool.query(
        `update organizations set name = 'Palm 100% Cinema' where id = $1`,
        [orgId],
      );
      const search = async (text: string) =>
        (
          await http()
            .get('/platform/cinemas')
            .query({ search: text })
            .set('cookie', cookie)
            .expect(200)
        ).body.data as { id: string }[];

      expect(await search('palm 100')).toEqual([
        { id: orgId, name: 'Palm 100% Cinema', slug: expect.any(String) },
      ]);
      expect(await search('100%c')).toEqual([]);
      await http().get('/platform/cinemas').expect(401);
    });

    it('needs a cinema, and other tiers can’t have one', async () => {
      const { orgId } = await signup();
      expect((await addFor('PLN_new')).status).toBe(400);
      expect((await addFor('PLN_new', randomUUID())).status).toBe(404);
      await add('PLN_new', { organizationId: orgId }).expect(400);

      const added = await addFor('PLN_new', orgId);
      expect(added.body.data).toMatchObject({
        tier: 'enterprise',
        status: 'hidden',
        cinema: { id: orgId },
      });
      const { key } = added.body.data as PlatformPlanView;
      expect((await planOf(key)).cinema).toMatchObject({ id: orgId });
      expect((await planOf('pro_monthly')).cinema).toBeNull();
    });

    it('is seen and bought by its own cinema only, once on sale', async () => {
      const [owner, stranger] = [await signup(), await signup()];
      const added = await addFor('PLN_ours', owner.orgId);
      const { id } = added.body.data as PlatformPlanView;
      const buy = (session: typeof owner) =>
        dash('post', '/billing/subscribe', session).send({
          planId: id,
          billingEmail: `billing-${session.orgId}@cinema.test`,
        });
      const offered = async (session: typeof owner) =>
        (
          (await dash('get', '/billing', session).expect(200)).body.data
            .plans as { id: string }[]
        ).some((plan) => plan.id === id);

      expect(await offered(owner)).toBe(false);
      await buy(owner).expect(404);

      await send('patch', `/${id}`, { status: 'on_sale' }).expect(200);
      expect(await offered(owner)).toBe(true);
      expect(await offered(stranger)).toBe(false);
      await buy(stranger).expect(404);

      const paid = await buy(owner).expect(201);
      expect(
        paystack.transactions.get(paid.body.data.reference as string)!.plan,
      ).toBe('PLN_ours');
    });

    it('sells one to each cinema at each interval', async () => {
      const [first, second] = [await signup(), await signup()];
      const sell = async (code: string, orgId: string) => {
        const { id } = (await addFor(code, orgId)).body
          .data as PlatformPlanView;
        return send('patch', `/${id}`, { status: 'on_sale' });
      };
      expect((await sell('PLN_a', first.orgId)).status).toBe(200);
      expect((await sell('PLN_b', second.orgId)).status).toBe(200);
      expect(errorOf(await sell('PLN_c', first.orgId))).toBe(
        'plan_already_on_sale',
      );
    });
  });

  describe('refreshing prices', () => {
    it('copies new prices, retired plans included, and says what failed', async () => {
      await send('post', '/refresh').expect(200);
      await change('basic_monthly', { status: 'retired' });
      paystack.plans.set('PLN_basic_monthly_test', { amount: 5_000_000 });
      paystack.plans.set('PLN_pro_annual_test', null);
      paystack.plans.set('PLN_basic_annual_test', { interval: 'monthly' });

      const res = await send('post', '/refresh').expect(200);
      expect(res.body.data).toEqual({
        changed: 1,
        failed: expect.arrayContaining([
          { name: expect.any(String) as string, reason: 'Plan not found' },
          {
            name: expect.any(String) as string,
            reason: 'Paystack bills it monthly, not annually',
          },
        ]) as unknown,
      });
      expect((await planOf('basic_monthly')).amount).toBe(5_000_000);
      expect((await planOf('basic_annual')).interval).toBe('annually');
    });

    it('says when Paystack turns the key down', async () => {
      paystack.revokedKeys.add('sk_test_billing_good');
      expect(errorOf(await send('post', '/refresh'))).toBe(
        'billing_key_rejected',
      );
    });
  });

  it('can read every subscription as the platform, and change none', async () => {
    const { orgId } = await subscribe('pro_monthly');
    const other = await signup();
    const db = ctx.app.get(DbService);
    const read = (tx: Database | Transaction) =>
      tx.select({ orgId: subscriptions.organizationId }).from(subscriptions);

    expect(await db.withPlatform(read)).toEqual([{ orgId }]);
    expect(
      await db.withTenant({ orgId: other.orgId, livemode: true }, read),
    ).toEqual([]);
    expect(await read(db.client)).toEqual([]);

    const changed = await db.withPlatform((tx) =>
      tx.update(subscriptions).set({ status: 'cancelled' }).returning(),
    );
    expect(changed).toEqual([]);
  });
});
