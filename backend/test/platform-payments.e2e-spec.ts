import { getQueueToken } from '@nestjs/bullmq';
import type { Queue } from 'bullmq';
import type { RedisClientType } from 'redis';
import { REDIS_CLIENT } from '@src/common/cache';
import type { PlatformPaymentView } from '@src/common/types';
import {
  BILLING_QUEUE,
  PROCESS_BILLING_EVENT_JOB,
} from '@src/common/types/constants';
import { DAY_MS } from '@src/common/util';
import { eventually, useE2eApp } from './utils/e2e-app';

const SUPER_ADMIN = 'super@nimbus.test';

describe('Platform payments (e2e)', () => {
  const { ctx, http, signup, subscribe, dash, seq, billingWebhook } =
    useE2eApp();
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

  const send = (method: 'get' | 'post', path = '', body?: object) =>
    http()
      [method](`/platform/payments${path}`)
      .set('cookie', cookie)
      .send(body);
  const list = async () =>
    (await send('get', '?limit=100').expect(200)).body
      .data as PlatformPaymentView[];
  const errorOf = (res: { body: { error: { code: string } } }) =>
    res.body.error.code;
  const latestLog = async () =>
    (
      await http()
        .get('/platform/logs?limit=1')
        .set('cookie', cookie)
        .expect(200)
    ).body.data[0] as object;
  const subscriptionOf = async (session: { accessToken: string }) =>
    (await dash('get', '/billing', session).expect(200)).body.data
      .subscription as { status: string; graceEndsAt: string | null } | null;
  const customer = () => {
    const n = seq();
    return {
      email: `stranger${n}@example.com`,
      code: `CUS_unknown_${n}`,
      subscription: `SUB_unknown_${n}`,
    };
  };

  /** What Paystack sends when a plan is paid for, without the cinema it's for. */
  const charge = (
    { email, code }: ReturnType<typeof customer>,
    overrides: object = {},
  ) => ({
    event: 'charge.success',
    data: {
      id: `charge_unknown_${seq()}`,
      status: 'success',
      reference: `ref_${seq()}`,
      amount: 25_000_000,
      currency: 'NGN',
      paid_at: new Date().toISOString(),
      customer: { email, customer_code: code },
      plan: { plan_code: 'PLN_pro_monthly_test' },
      authorization: { authorization_code: 'AUTH_secret' },
      ...overrides,
    },
  });
  const created = ({
    email,
    code,
    subscription,
  }: ReturnType<typeof customer>) => ({
    event: 'subscription.create',
    data: {
      id: `create_unknown_${seq()}`,
      status: 'active',
      subscription_code: subscription,
      email_token: 'TOKEN_secret',
      next_payment_date: new Date(Date.now() + 30 * DAY_MS).toISOString(),
      customer: { email, customer_code: code },
      plan: { plan_code: 'PLN_pro_monthly_test' },
    },
  });
  type Event = { data: { id: string } };
  const idOf = async ({ data }: Event) => {
    const { rows } = await ctx.ownerPool.query<{ id: string }>(
      'select id from billing_events where provider_event_id = $1',
      [data.id],
    );
    return rows[0]?.id;
  };
  const stateOf = async ({ data }: Event) => {
    const { rows } = await ctx.ownerPool.query<{
      processed_at: Date | null;
      failed_at: Date | null;
    }>(
      'select processed_at, failed_at from billing_events where provider_event_id = $1',
      [data.id],
    );
    return rows[0];
  };
  const listed = async (event: Event) => {
    let found: PlatformPaymentView | undefined;
    await eventually(async () => {
      const id = await idOf(event);
      found = (await list()).find((item) => item.id === id);
      expect(found).toBeDefined();
    });
    return found!;
  };
  const processed = (event: Event) =>
    eventually(async () => {
      expect((await stateOf(event)).processed_at).not.toBeNull();
    });
  /** An event that has run out of tries, for a plan Nimbus doesn't have. */
  const failing = async (orgId: string) => {
    const planCode = `PLN_missing_${seq()}`;
    const event = charge(customer(), { plan: { plan_code: planCode } });
    const { rows } = await ctx.ownerPool.query<{ id: string }>(
      `insert into billing_events
         (organization_id, event_type, provider_event_id, plan_code, payload)
       values ($1, 'charge.success', $2, $3, $4) returning id`,
      [orgId, event.data.id, planCode, event],
    );
    const { id } = rows[0];
    const queue = ctx.app.get<Queue>(getQueueToken(BILLING_QUEUE));
    await queue.add(
      PROCESS_BILLING_EVENT_JOB,
      { eventId: id },
      { jobId: `billing-event-${id}`, attempts: 1, removeOnFail: true },
    );
    await listed(event);
    return { id, event, planCode };
  };

  beforeAll(async () => {
    cookie = await signIn();
  });

  it('is only for platform admins, and only the super admin makes changes', async () => {
    const owner = await signup();
    await http()
      .get('/platform/payments')
      .set('authorization', `Bearer ${owner.accessToken}`)
      .expect(401);

    const event = charge(customer());
    await billingWebhook(event).expect(200);
    const { id } = await listed(event);

    const email = 'payments-viewer@nimbus.test';
    await http()
      .post('/platform/admins')
      .set('cookie', cookie)
      .send({ email })
      .expect(201);
    const superAdmin = cookie;
    cookie = await signIn(email);
    try {
      await listed(event);
      for (const res of [
        await send('post', `/${id}/match`, { organizationId: owner.orgId }),
        await send('post', `/${id}/retry`),
        await send('post', `/${id}/ignore`),
      ]) {
        expect(res.status).toBe(403);
        expect(errorOf(res)).toBe('super_admin_only');
      }
    } finally {
      cookie = superAdmin;
    }
  });

  it('matches a payment to a cinema, with the rest from that customer', async () => {
    const session = await signup();
    const who = customer();
    const [paid, started] = [charge(who), created(who)];
    await billingWebhook(paid).expect(200);
    await billingWebhook(started).expect(200);

    const payment = await listed(paid);
    await listed(started);
    expect(payment).toMatchObject({
      eventType: 'charge.success',
      cinema: null,
      planName: expect.any(String) as string,
      customerEmail: who.email,
      amount: 25_000_000,
      currency: 'NGN',
      error: null,
    });
    expect(JSON.stringify(await list())).not.toMatch(/secret/);
    expect(errorOf(await send('post', `/${payment.id}/retry`))).toBe(
      'payment_not_matched',
    );
    expect(await subscriptionOf(session)).toBeNull();

    const { body } = await send('post', `/${payment.id}/match`, {
      organizationId: session.orgId,
    }).expect(200);
    expect(body.data).toEqual({ matched: 2, failed: 0 });
    expect(await subscriptionOf(session)).toMatchObject({ status: 'active' });
    expect(await latestLog()).toMatchObject({
      action: 'payment.matched',
      target: 'Filmhouse',
      details: { from: who.email },
    });
    const { rows } = await ctx.ownerPool.query(
      'select provider_subscription_code as code from subscriptions where organization_id = $1',
      [session.orgId],
    );
    expect(rows).toEqual([{ code: who.subscription }]);

    // A renewal says no more than the first payment did, but the customer is known now.
    const renewal = charge(who);
    await billingWebhook(renewal).expect(200);
    await processed(renewal);
    expect(
      errorOf(
        await send('post', `/${payment.id}/match`, {
          organizationId: session.orgId,
        }),
      ),
    ).toBe('payment_already_handled');
  });

  it('leaves out messages that have nothing to do with a subscription', async () => {
    const shop = charge(customer(), { plan: {} });
    const transfer = {
      event: 'transfer.success',
      data: { id: `transfer_${seq()}` },
    };
    for (const event of [shop, transfer]) {
      await billingWebhook(event).expect(200);
      await processed(event);
      expect((await stateOf(event)).failed_at).toBeNull();
    }
  });

  it('lists one that keeps failing, and tries it again', async () => {
    const session = await signup();
    const { id, event, planCode } = await failing(session.orgId);
    const reason = `No plan in Nimbus has the code ${planCode}. Add it, then try again.`;
    expect(await listed(event)).toMatchObject({
      cinema: { id: session.orgId },
      planName: null,
      error: reason,
    });

    const again = await send('post', `/${id}/retry`).expect(409);
    expect(again.body.error).toMatchObject({
      code: 'payment_failed_again',
      details: { reason },
    });
    expect(
      errorOf(
        await send('post', `/${id}/match`, { organizationId: session.orgId }),
      ),
    ).toBe('payment_already_matched');

    await ctx.ownerPool.query(
      `insert into plans (key, name, tier, interval, plan_code, entitlements, is_public)
       select $1, 'Found again', tier, interval, $1, entitlements, false
       from plans where key = 'pro_monthly'`,
      [planCode],
    );
    await send('post', `/${id}/retry`).expect(204);
    expect(await subscriptionOf(session)).toMatchObject({ status: 'active' });
    expect((await list()).map((item) => item.id)).not.toContain(id);
    expect(await latestLog()).toMatchObject({
      action: 'payment.retried',
      target: 'Filmhouse',
    });
  });

  it('tries again by itself when Paystack sends one again', async () => {
    const session = await signup();
    const who = customer();
    const event = charge(who);
    await billingWebhook(event).expect(200);
    await listed(event);

    await ctx.ownerPool.query(
      'update organizations set billing_email = $2 where id = $1',
      [session.orgId, who.email],
    );
    await billingWebhook(event).expect(200);
    await processed(event);
    expect(await subscriptionOf(session)).toMatchObject({ status: 'active' });

    // With a plan of its own, the cinema's payment no longer needs the missing one.
    const other = await signup();
    const failed = await failing(other.orgId);
    await subscribe(other);
    await billingWebhook(failed.event).expect(200);
    await processed(failed.event);
  });

  it('lists one that has waited for an hour, as if its job was lost', async () => {
    const event = charge(customer());
    await ctx.ownerPool.query(
      `insert into billing_events (event_type, provider_event_id, payload, created_at)
       values ('charge.success', $1, $2, now() - interval '61 minutes')`,
      [event.data.id, event],
    );
    await listed(event);
  });

  it('ignores one for good', async () => {
    const who = customer();
    const event = charge(who);
    await billingWebhook(event).expect(200);
    const { id } = await listed(event);

    await send('post', `/${id}/ignore`).expect(204);
    expect((await list()).map((item) => item.id)).not.toContain(id);
    expect(await latestLog()).toMatchObject({
      action: 'payment.ignored',
      target: who.email,
    });
    expect(errorOf(await send('post', `/${id}/ignore`))).toBe(
      'payment_already_handled',
    );
    await send('post', `/${crypto.randomUUID()}/ignore`).expect(404);
  });

  describe('failed renewals', () => {
    const subscribed = async (status: string, grace: string | null) => {
      const session = await signup();
      const who = customer();
      await ctx.ownerPool.query(
        `insert into subscriptions (organization_id, plan_id, status, grace_ends_at,
           current_period_start, provider_customer_code, provider_subscription_code)
         select $1, id, $2::subscription_status, now() + $3::interval, now(), $4, $5
         from plans where key = 'pro_monthly'`,
        [session.orgId, status, grace, who.code, who.subscription],
      );
      return { session, who };
    };
    const failure = (
      { subscription }: ReturnType<typeof customer>,
      orgId: string,
    ) => ({
      event: 'invoice.payment_failed',
      data: {
        id: `failed_${seq()}`,
        subscription: { subscription_code: subscription },
        metadata: { orgId },
      },
    });

    it('stay suspended after another one, with no email', async () => {
      const { session, who } = await subscribed('suspended', '-3 days');
      const before = await subscriptionOf(session);
      ctx.platformMail.mockClear();
      const event = failure(who, session.orgId);
      await billingWebhook(event).expect(200);
      await processed(event);

      expect(await subscriptionOf(session)).toEqual(before);
      expect(ctx.platformMail).not.toHaveBeenCalled();
    });

    it('don’t count once a later payment went through', async () => {
      const { session, who } = await subscribed('active', null);
      const event = failure(who, session.orgId);
      await ctx.ownerPool.query(
        `insert into billing_events (organization_id, event_type, provider_event_id, payload, created_at, failed_at)
         values ($1, $2, $3, $4, now() - interval '2 days', now())`,
        [session.orgId, event.event, event.data.id, event],
      );
      await send('post', `/${await idOf(event)}/retry`).expect(204);
      expect(await subscriptionOf(session)).toMatchObject({ status: 'active' });

      const current = failure(who, session.orgId);
      await billingWebhook(current).expect(200);
      await processed(current);
      expect(await subscriptionOf(session)).toMatchObject({
        status: 'past_due',
      });
    });
  });
});
