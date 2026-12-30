import { getQueueToken } from '@nestjs/bullmq';
import type { Queue } from 'bullmq';
import type { RedisClientType } from 'redis';
import { BillingWebhooksService } from '@src/billing/billing-webhooks.service';
import { SubscriptionsService } from '@src/billing/subscriptions.service';
import { REDIS_CLIENT } from '@src/common/cache';
import type {
  PlatformCinemaSummary,
  PlatformCinemaView,
} from '@src/common/types';
import { BILLING_QUEUE } from '@src/common/types/constants';
import { DAY_MS } from '@src/common/util';
import {
  BASIC_ENTITLEMENTS,
  PRO_ENTITLEMENTS,
} from '@src/entitlements/entitlements.constants';
import { EntitlementsService } from '@src/entitlements/entitlements.service';
import { useE2eApp } from './utils/e2e-app';

const SUPER_ADMIN = 'super@nimbus.test';

describe('Platform cinemas (e2e)', () => {
  const { ctx, http, signup, dash, seq } = useE2eApp();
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

  const send = (method: 'get' | 'post' | 'put', path = '', body?: object) =>
    http()[method](`/platform/cinemas${path}`).set('cookie', cookie).send(body);
  const view = async (orgId: string) =>
    (await send('get', `/${orgId}`).expect(200)).body
      .data as PlatformCinemaView;
  const search = async (text: string, query = '') =>
    (await send('get', `?search=${encodeURIComponent(text)}${query}`)).body as {
      data: PlatformCinemaSummary[];
      meta: { total: number; hasNextPage: boolean };
    };
  const setLimits = (orgId: string, limits: object, reason = 'Festival week') =>
    send('put', `/${orgId}/limits`, { limits, reason });
  const giveTime = (orgId: string, until: Date) =>
    send('post', `/${orgId}/extend-grace-period`, { until });
  const errorOf = (res: { body: { error: { code: string } } }) =>
    res.body.error.code;
  const latestLog = async () =>
    (
      await http()
        .get('/platform/logs?limit=1')
        .set('cookie', cookie)
        .expect(200)
    ).body.data[0] as object;
  const inDays = (days: number) => new Date(Date.now() + days * DAY_MS);

  const subscribe = async (
    status = 'active',
    graceEndsAt: Date | null = null,
  ) => {
    const session = await signup();
    await ctx.ownerPool.query(
      `insert into subscriptions (organization_id, plan_id, status, grace_ends_at)
       select $1, id, $2, $3 from plans where key = 'pro_monthly'`,
      [session.orgId, status, graceEndsAt],
    );
    await ctx.app.get(EntitlementsService).clear(session.orgId);
    await ctx.app.get(SubscriptionsService).clear(session.orgId);
    return session;
  };
  const rename = async (orgId: string, name: string) => {
    await ctx.ownerPool.query(
      'update organizations set name = $2 where id = $1',
      [orgId, name],
    );
  };
  const effective = async (orgId: string) =>
    ctx.app.get(EntitlementsService).getAll(orgId);

  beforeAll(async () => {
    cookie = await signIn();
  });

  it('is only for platform admins, and only the super admin makes changes', async () => {
    const owner = await subscribe('past_due', inDays(1));
    await http()
      .get(`/platform/cinemas/${owner.orgId}`)
      .set('authorization', `Bearer ${owner.accessToken}`)
      .expect(401);

    const email = 'cinemas-viewer@nimbus.test';
    await http()
      .post('/platform/admins')
      .set('cookie', cookie)
      .send({ email })
      .expect(201);
    const superAdmin = cookie;
    cookie = await signIn(email);
    try {
      await send('get').expect(200);
      await view(owner.orgId);
      for (const res of [
        await setLimits(owner.orgId, { 'locations.max': 20 }),
        await giveTime(owner.orgId, inDays(5)),
      ]) {
        expect(res.status).toBe(403);
        expect(errorOf(res)).toBe('super_admin_only');
      }
    } finally {
      cookie = superAdmin;
    }
  });

  it('lists cinemas with their plan and ticket use, unpaid ones first', async () => {
    const group = `Group ${seq()}`;
    const [free, paid, unpaid] = [
      await signup(),
      await subscribe(),
      await subscribe('suspended'),
    ];
    await rename(free.orgId, `${group} A`);
    await rename(paid.orgId, `${group} B`);
    await rename(unpaid.orgId, `${group} C`);
    await ctx.ownerPool.query(
      `insert into usage_counters (organization_id, key, period_start, value)
       select organization_id, 'tickets',
              date_trunc('day', started_at at time zone 'utc') at time zone 'utc', 42
       from subscriptions where organization_id = $1`,
      [paid.orgId],
    );

    const { data, meta } = await search(group);
    expect(data.map(({ id }) => id)).toEqual([
      unpaid.orgId,
      free.orgId,
      paid.orgId,
    ]);
    expect(meta.total).toBe(3);
    expect(data[1].subscription).toBeNull();
    expect(data[1].tickets.limit).toBe(BASIC_ENTITLEMENTS['tickets.monthly']);
    expect(data[2]).toMatchObject({
      subscription: { status: 'active', plan: { key: 'pro_monthly' } },
      tickets: { used: 42, limit: PRO_ENTITLEMENTS['tickets.monthly'] },
    });
    // What paying would bring back, not the Basic limits it has meanwhile.
    expect(data[0].tickets.limit).toBe(PRO_ENTITLEMENTS['tickets.monthly']);
    expect(JSON.stringify(data)).not.toMatch(/token|authorizationCode/i);

    const second = await search(group, '&limit=2&page=2');
    expect(second.data.map(({ id }) => id)).toEqual([paid.orgId]);
    expect(second.meta).toMatchObject({ total: 3, hasNextPage: false });
  });

  it('shows each cinema its latest subscription only', async () => {
    const session = await subscribe();
    await ctx.ownerPool.query(
      `insert into subscriptions (organization_id, plan_id, status, started_at)
       select $1, id, 'cancelled', now() - interval '90 days' from plans where key = 'basic_monthly'`,
      [session.orgId],
    );
    const { name } = await view(session.orgId);
    const { data } = await search(name);
    const rows = data.filter(({ id }) => id === session.orgId);
    expect(rows).toHaveLength(1);
    expect(rows[0].subscription?.plan.key).toBe('pro_monthly');
  });

  it('answers 404 for a cinema that does not exist', async () => {
    const id = '00000000-0000-4000-8000-000000000000';
    await send('get', `/${id}`).expect(404);
    await setLimits(id, {}).expect(404);
    await giveTime(id, inDays(2)).expect(404);
  });

  describe('custom limits', () => {
    it('go on top of the plan, and come off again', async () => {
      const { orgId } = await subscribe();
      await effective(orgId);
      const res = await setLimits(orgId, {
        'locations.max': 40,
        'reports.export': false,
      }).expect(200);
      expect(res.body.data.planLimits).toEqual(PRO_ENTITLEMENTS);
      expect(res.body.data.customLimits).toHaveLength(2);
      expect(res.body.data.customLimits).toContainEqual(
        expect.objectContaining({
          key: 'locations.max',
          value: 40,
          reason: 'Festival week',
          setBy: SUPER_ADMIN,
        }),
      );
      expect(await effective(orgId)).toEqual({
        ...PRO_ENTITLEMENTS,
        'locations.max': 40,
        'reports.export': false,
      });
      expect(await latestLog()).toMatchObject({
        action: 'cinema.limits_changed',
        actorEmail: SUPER_ADMIN,
        details: { reason: 'Festival week' },
      });

      await setLimits(
        orgId,
        { 'locations.max': 40, 'screens.max': 90 },
        'New site',
      ).expect(200);
      const { customLimits } = await view(orgId);
      expect(
        Object.fromEntries(
          customLimits.map(({ key, reason }) => [key, reason]),
        ),
      ).toEqual({
        'locations.max': 'Festival week',
        'screens.max': 'New site',
      });

      await setLimits(orgId, {}, 'Back to the plan').expect(200);
      expect(await effective(orgId)).toEqual(PRO_ENTITLEMENTS);
    });

    it('show on every plan the cinema can choose', async () => {
      const session = await subscribe();
      await setLimits(session.orgId, { 'locations.max': 40 }).expect(200);
      const { body } = await dash('get', '/billing', session).expect(200);
      const plans = body.data.plans as {
        entitlements: Record<string, unknown>;
      }[];
      expect(
        plans.map(({ entitlements }) => entitlements['locations.max']),
      ).toEqual([40, 40, 40, 40]);
      expect(plans[0].entitlements['screens.max']).toBe(
        BASIC_ENTITLEMENTS['screens.max'],
      );
    });

    it('raise the ticket limit shown for the cinema', async () => {
      const { orgId } = await subscribe();
      await setLimits(orgId, { 'tickets.monthly': 80_000 }).expect(200);
      expect((await view(orgId)).usage.tickets.limit).toBe(80_000);
    });

    it('log nothing when nothing changes', async () => {
      const { orgId } = await subscribe();
      await setLimits(orgId, { 'locations.max': 40 }).expect(200);
      const before = await latestLog();
      await setLimits(orgId, { 'locations.max': 40 }, 'Again').expect(200);
      expect(await latestLog()).toEqual(before);
    });

    it('need a reason and real values', async () => {
      const { orgId } = await subscribe();
      for (const [limits, reason] of [
        [{ 'locations.max': 40 }, '  '],
        [{ 'locations.max': 0 }, 'Too few'],
        [{ 'locations.max': null }, 'Not a number'],
        [{ 'tickets.hard_stop_pct': 101 }, 'Too many'],
        [{ unknown: 1 }, 'No such limit'],
      ] as const) {
        await setLimits(orgId, limits, reason).expect(400);
      }
      expect((await view(orgId)).customLimits).toEqual([]);
    });
  });

  describe('more time to pay', () => {
    const suspensionAt = async (orgId: string) => {
      const queue = ctx.app.get<Queue>(getQueueToken(BILLING_QUEUE));
      const jobs = await queue.getDelayed();
      return jobs
        .filter(({ data }) => (data as { orgId?: string }).orgId === orgId)
        .map(({ timestamp, delay }) => timestamp + delay);
    };
    const suspend = async (orgId: string) => {
      const { subscription } = await view(orgId);
      await ctx.app
        .get(BillingWebhooksService)
        .suspendIfStillPastDue(orgId, subscription!.id);
      return (await view(orgId)).subscription!.status;
    };

    it('moves the date live sales stop, and tells the cinema', async () => {
      const { orgId } = await subscribe('past_due', inDays(2));
      const until = inDays(9);
      ctx.platformMail.mockClear();
      const res = await giveTime(orgId, until).expect(200);
      expect(res.body.data.subscription).toMatchObject({
        status: 'past_due',
        graceEndsAt: until.toISOString(),
      });
      const [stopsAt] = await suspensionAt(orgId);
      expect(Math.abs(stopsAt - until.getTime())).toBeLessThan(2000);
      expect(await suspend(orgId)).toBe('past_due');
      expect(ctx.platformMail).toHaveBeenCalledTimes(1);
      expect(ctx.platformMail.mock.calls[0][1]).toMatchObject({
        subject: expect.stringContaining('More time to pay') as string,
      });
      expect(await latestLog()).toMatchObject({
        action: 'cinema.payment_deadline_extended',
        details: { to: until.toISOString() },
      });
    });

    it('opens live sales again after a suspension, until the new date', async () => {
      const session = await subscribe('suspended', inDays(-1));
      const { orgId } = session;
      const subscriptions = ctx.app.get(SubscriptionsService);
      expect(await subscriptions.canUseLive(orgId)).toBe(false);

      await giveTime(orgId, inDays(3)).expect(200);
      expect(await subscriptions.canUseLive(orgId)).toBe(true);
      expect(await effective(orgId)).toEqual(PRO_ENTITLEMENTS);
      const billing = await dash('get', '/billing', session).expect(200);
      expect(billing.body.data.subscription.status).toBe('past_due');

      await ctx.ownerPool.query(
        `update subscriptions set grace_ends_at = now() - interval '1 second'
         where organization_id = $1`,
        [orgId],
      );
      expect(await suspend(orgId)).toBe('suspended');
    });

    it('is only for cinemas that owe, and only makes the time longer', async () => {
      const paid = await subscribe();
      const free = await signup();
      for (const { orgId } of [paid, free]) {
        const res = await giveTime(orgId, inDays(3)).expect(409);
        expect(errorOf(res)).toBe('subscription_current');
      }

      const { orgId } = await subscribe('past_due', inDays(5));
      expect(errorOf(await giveTime(orgId, inDays(4)).expect(409))).toBe(
        'grace_already_longer',
      );
      await giveTime(orgId, inDays(-1)).expect(400);
      await giveTime(orgId, inDays(31)).expect(400);
      expect(await suspensionAt(orgId)).toEqual([]);
    });
  });
});
