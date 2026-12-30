import { EntitlementsService } from '@src/entitlements/entitlements.service';
import { SubscriptionsService } from '@src/billing/subscriptions.service';
import { BillingWebhooksService } from '@src/billing/billing-webhooks.service';
import { BASIC_ENTITLEMENTS } from '@src/entitlements/entitlements.constants';
import { DAY_MS } from '@src/common/util';
import { RetiredPlansService } from '@src/billing/retired-plans.service';
import { eventually, useE2eApp } from './utils/e2e-app';
import { resetPlans } from './utils/test-db';

describe('Billing (e2e)', () => {
  const {
    ctx,
    dash,
    api,
    signup,
    verify,
    createApiKey,
    location,
    billingWebhook,
    paystack,
    http,
    seq,
  } = useE2eApp();

  const clearBillingCaches = async (orgId: string) => {
    await ctx.app.get(EntitlementsService).clear(orgId);
    await ctx.app.get(SubscriptionsService).clear(orgId);
  };

  const planId = async (key: string): Promise<string> => {
    const result = await ctx.ownerPool.query<{ id: string }>(
      'select id from plans where key = $1',
      [key],
    );
    return result.rows[0].id;
  };

  const subscribe = async (orgId: string, key = 'pro_monthly') => {
    await ctx.ownerPool.query(
      `insert into subscriptions (organization_id, plan_id, status, started_at)
       values ($1, $2, 'active', now())`,
      [orgId, await planId(key)],
    );
    await clearBillingCaches(orgId);
  };

  const setOverride = (orgId: string, key: string, value: boolean | number) =>
    ctx.ownerPool.query(
      `insert into entitlement_overrides (organization_id, key, value, reason, set_by)
       values ($1, $2, $3::jsonb, 'test', 'e2e')
       on conflict (organization_id, key)
       do update set value = excluded.value`,
      [orgId, key, JSON.stringify(value)],
    );

  const planDetails = async (key = 'pro_monthly') => {
    const result = await ctx.ownerPool.query<{
      id: string;
      plan_code: string;
    }>('select id, plan_code from plans where key = $1', [key]);
    return result.rows[0];
  };

  const billingEmail = () => `billing${seq()}@example.com`;
  const futureDate = () => new Date(Date.now() + 30 * DAY_MS);

  const startCheckout = async (
    session: { accessToken: string },
    key = 'pro_monthly',
    email = billingEmail(),
  ) => {
    const plan = await planDetails(key);
    const res = await dash('post', '/billing/subscribe', session)
      .send({ planId: plan.id, billingEmail: email })
      .expect(201);

    return {
      planId: plan.id,
      planCode: plan.plan_code,
      email,
      reference: res.body.data.reference as string,
      authorizationUrl: res.body.data.authorizationUrl as string,
    };
  };

  const providerDetails = () => {
    const n = seq();
    return {
      subscriptionCode: `sub_${n}`,
      emailToken: `tok_${n}`,
      customerCode: `cus_${n}`,
      authorizationCode: `auth_${n}`,
    };
  };

  const providerPayload = (
    checkout: Awaited<ReturnType<typeof startCheckout>>,
    provider: ReturnType<typeof providerDetails>,
    orgId: string,
  ) => ({
    customer: { email: checkout.email, customer_code: provider.customerCode },
    plan: { plan_code: checkout.planCode },
    subscription_code: provider.subscriptionCode,
    email_token: provider.emailToken,
    authorization: { authorization_code: provider.authorizationCode },
    metadata: { orgId, planId: checkout.planId },
  });

  const chargeEvent = (
    checkout: Awaited<ReturnType<typeof startCheckout>>,
    provider: ReturnType<typeof providerDetails>,
    orgId: string,
    reference = checkout.reference,
    id = `charge_${seq()}`,
  ) => ({
    event: 'charge.success',
    data: {
      ...providerPayload(checkout, provider, orgId),
      // Paystack sends back what the checkout was started with, but no subscription code.
      metadata: paystack.transactions.get(reference)!.metadata,
      subscription_code: undefined,
      email_token: undefined,
      id,
      status: 'success',
      reference,
      amount: 250_000,
      currency: 'NGN',
      paid_at: new Date().toISOString(),
    },
  });

  const subscriptionCreateEvent = (
    checkout: Awaited<ReturnType<typeof startCheckout>>,
    provider: ReturnType<typeof providerDetails>,
    orgId: string,
    nextPaymentDate: Date,
    id = `subevt_${seq()}`,
  ) => ({
    event: 'subscription.create',
    data: {
      ...providerPayload(checkout, provider, orgId),
      metadata: undefined,
      id,
      status: 'active',
      created_at: new Date().toISOString(),
      next_payment_date: nextPaymentDate.toISOString(),
    },
  });

  const activate = async (
    session: { accessToken: string; orgId: string },
    key = 'pro_monthly',
    email = billingEmail(),
  ) => {
    const checkout = await startCheckout(session, key, email);
    const provider = providerDetails();
    const nextPaymentDate = futureDate();
    const chargeId = `charge_${seq()}`;

    await billingWebhook(
      chargeEvent(
        checkout,
        provider,
        session.orgId,
        checkout.reference,
        chargeId,
      ),
    ).expect(200);
    const created = subscriptionCreateEvent(
      checkout,
      provider,
      session.orgId,
      nextPaymentDate,
    );
    await billingWebhook(created).expect(200);
    // The charge alone makes it active; this links the subscription.
    await processed(created.data.id);

    await eventually(async () => {
      const res = await dash('get', '/billing', session).expect(200);
      expect(res.body.data.subscription?.status).toBe('active');
    });

    return { checkout, provider, nextPaymentDate, chargeId };
  };

  /** Paystack's messages about a plan that starts when the current one runs out. */
  const scheduledPlan = (
    { checkout, provider }: Awaited<ReturnType<typeof activate>>,
    planCode: string,
  ) => {
    const { subscriptionCode: code, emailToken: token } = providerDetails();
    const data = {
      customer: { email: checkout.email, customer_code: provider.customerCode },
      plan: { plan_code: planCode },
      authorization: { authorization_code: provider.authorizationCode },
    };
    return {
      code,
      token,
      created: {
        event: 'subscription.create',
        data: {
          ...data,
          id: `subevt_${seq()}`,
          subscription_code: code,
          email_token: token,
          status: 'active',
          created_at: new Date().toISOString(),
          next_payment_date: futureDate().toISOString(),
        },
      },
      paid: {
        event: 'charge.success',
        data: { ...data, id: `charge_${seq()}`, status: 'success' },
      },
    };
  };

  const processed = (eventId: string) =>
    eventually(async () => {
      const { rows } = await ctx.ownerPool.query<{ processed_at: Date | null }>(
        'select processed_at from billing_events where provider_event_id = $1',
        [eventId],
      );
      expect(rows[0].processed_at).not.toBeNull();
    });

  const endPeriod = (orgId: string) =>
    ctx.ownerPool.query(
      `update subscriptions set next_payment_date = now() - interval '1 minute',
         current_period_end = now() - interval '1 minute' where organization_id = $1`,
      [orgId],
    );

  const sentTo = (email: string) =>
    ctx.platformMail.mock.calls
      .filter(([to]) => to === email)
      .map(([, sent]) => sent as { subject: string; text: string });

  it('lists public plans and Basic entitlements for an unsubscribed org', async () => {
    const session = await signup();

    const res = await dash('get', '/billing', session).expect(200);

    expect(res.body.data.subscription).toBeNull();
    expect(res.body.data.entitlements).toEqual(BASIC_ENTITLEMENTS);
    expect(
      res.body.data.plans.map((p: { key: string }) => p.key).sort(),
    ).toEqual(['basic_annual', 'basic_monthly', 'pro_annual', 'pro_monthly']);
    expect(res.body.data.usage).toEqual({
      locations: 0,
      screens: 0,
      staff: { members: 1, pendingInvites: 0 },
      liveApiKeys: 0,
      liveWebhookEndpoints: 0,
      tickets: {
        used: 0,
        limit: 5_000,
        hardStop: 5_400,
        periodStart: expect.any(String) as string,
      },
    });
  });

  it('shows a yearly discount, which only annual plans can have', async () => {
    const session = await signup();
    const setDiscount = (key: string, discount: number | null) =>
      ctx.ownerPool.query('update plans set discount = $1 where key = $2', [
        discount,
        key,
      ]);
    await setDiscount('pro_annual', 0.15);

    try {
      const { body } = await dash('get', '/billing', session).expect(200);
      const { plans } = body.data as {
        plans: { key: string; discount: number | null }[];
      };
      const discounts = Object.fromEntries(
        plans.map(({ key, discount }) => [key, discount]),
      );
      expect(discounts).toEqual({
        basic_monthly: null,
        basic_annual: null,
        pro_monthly: null,
        pro_annual: 0.15,
      });

      await setDiscount('pro_annual', 1);
      for (const [key, discount] of [
        ['pro_monthly', 0.15],
        ['pro_annual', 1.01],
        ['pro_annual', 0],
      ] as const) {
        await expect(setDiscount(key, discount)).rejects.toThrow(
          'plans_discount_check',
        );
      }
    } finally {
      await setDiscount('pro_annual', null);
    }
  });

  it('applies plan and override changes within the 60s cache window', async () => {
    const session = await signup();
    await subscribe(session.orgId);

    let res = await dash('get', '/billing', session).expect(200);
    expect(res.body.data.entitlements['locations.max']).toBe(10);
    expect(res.body.data.subscription.plan.tier).toBe('pro');
    expect(res.body.data.subscription.plan.entitlements['locations.max']).toBe(
      10,
    );
    // Paystack's tokens and card authorizations never reach the browser.
    expect(JSON.stringify(res.body.data)).not.toMatch(
      /providerEmailToken|authorizationCode|planCode/,
    );

    await setOverride(session.orgId, 'locations.max', 12);
    await clearBillingCaches(session.orgId);

    res = await dash('get', '/billing', session).expect(200);
    expect(res.body.data.entitlements['locations.max']).toBe(12);

    await ctx.ownerPool.query(
      `delete from entitlement_overrides where organization_id = $1 and key = 'locations.max'`,
      [session.orgId],
    );
    await clearBillingCaches(session.orgId);

    res = await dash('get', '/billing', session).expect(200);
    expect(res.body.data.entitlements['locations.max']).toBe(10);
  });

  it('enforces the plan rate limit per live API key', async () => {
    const session = await signup();
    await verify(session);
    await subscribe(session.orgId);
    const key = await createApiKey(session, 'secret', 'live');

    await setOverride(session.orgId, 'api.rate_limit_per_sec', 1);
    await clearBillingCaches(session.orgId);

    // The limit counts by clock second, so both requests have to land in the same one.
    await new Promise((resolve) =>
      setTimeout(resolve, 1000 - (Date.now() % 1000)),
    );
    await api('get', '/locations', key).expect(200);
    const limited = await api('get', '/locations', key).expect(429);
    expect(limited.body.error.code).toBe('rate_limit_exceeded');

    await ctx.ownerPool.query(
      `delete from entitlement_overrides where organization_id = $1 and key = 'api.rate_limit_per_sec'`,
      [session.orgId],
    );
    await clearBillingCaches(session.orgId);

    await api('get', '/locations', key).expect(200);
  });

  it('uses live plan limits for shared resources', async () => {
    const session = await signup();
    await subscribe(session.orgId);
    await setOverride(session.orgId, 'locations.max', 4);
    await clearBillingCaches(session.orgId);

    for (let i = 1; i <= 4; i++) {
      await dash('post', '/locations', session, 'test')
        .send(location(`Location ${i}`))
        .expect(201);
    }

    const limited = await dash('post', '/locations', session, 'test')
      .send(location('Location 5'))
      .expect(403);
    expect(limited.body.error).toMatchObject({
      code: 'plan_limit_reached',
      details: { key: 'locations.max', limit: 4 },
    });
  });

  it('says so when Paystack is why a checkout failed', async () => {
    const session = await signup();
    const { id } = await planDetails('basic_monthly');
    const subscribe = () =>
      dash('post', '/billing/subscribe', session).send({
        planId: id,
        billingEmail: `money-${session.orgId}@example.com`,
      });
    const started = await subscribe().expect(201);
    const { secretKey } = paystack.transactions.get(
      started.body.data.reference as string,
    )!;

    paystack.revokedKeys.add(secretKey);
    const failed = await subscribe().expect(502);
    paystack.revokedKeys.delete(secretKey);
    expect(failed.body.error.code).toBe('payment_provider_unavailable');
  });

  it('starts Paystack checkout with the billing email and plan metadata', async () => {
    const session = await signup();
    const checkout = await startCheckout(session, 'pro_monthly');

    expect(checkout.planCode).toBeTruthy();
    expect(checkout.authorizationUrl).toContain('checkout.paystack.com');
    const transaction = paystack.transactions.get(checkout.reference)!;
    expect(transaction.email).toBe(checkout.email);
    expect(transaction.plan).toBe(checkout.planCode);
    expect(transaction.metadata).toEqual({
      orgId: session.orgId,
      planId: checkout.planId,
    });

    const overview = await dash('get', '/billing', session).expect(200);
    expect(overview.body.data.billingEmail).toBe(checkout.email);
  });

  it('links the first payment and subscription idempotently', async () => {
    const session = await signup();
    const active = await activate(session);

    let overview = await dash('get', '/billing', session).expect(200);
    expect(overview.body.data.subscription).toMatchObject({
      status: 'active',
      cancelAtPeriodEnd: false,
    });
    expect(overview.body.data.subscription.plan.key).toBe('pro_monthly');
    expect(overview.body.data.entitlements['locations.max']).toBe(10);
    await eventually(async () => {
      expect(
        sentTo(active.checkout.email).some(({ subject }) =>
          subject.includes('subscription is active'),
        ),
      ).toBe(true);
    });

    await billingWebhook(
      chargeEvent(
        active.checkout,
        active.provider,
        session.orgId,
        active.checkout.reference,
        active.chargeId,
      ),
    ).expect(200);
    const [{ count }] = (
      await ctx.ownerPool.query<{ count: string }>(
        'select count(*) from billing_events where provider_event_id = $1',
        [active.chargeId],
      )
    ).rows;
    expect(Number(count)).toBe(1);

    const again = await dash('post', '/billing/subscribe', session)
      .send({ planId: active.checkout.planId })
      .expect(409);
    expect(again.body.error.code).toBe('subscription_exists');

    overview = await dash('get', '/billing', session).expect(200);
    expect(overview.body.data.subscription.status).toBe('active');
  });

  it('updates renewal dates from invoice.create', async () => {
    const session = await signup();
    const active = await activate(session);
    const nextPaymentDate = futureDate();

    await billingWebhook({
      event: 'invoice.create',
      data: {
        ...providerPayload(active.checkout, active.provider, session.orgId),
        id: `invoice_${seq()}`,
        next_payment_date: nextPaymentDate.toISOString(),
      },
    }).expect(200);

    await eventually(async () => {
      const overview = await dash('get', '/billing', session).expect(200);
      expect(overview.body.data.subscription.nextPaymentDate).toBe(
        nextPaymentDate.toISOString(),
      );
    });
    await eventually(async () => {
      expect(
        sentTo(active.checkout.email).some(({ subject }) =>
          subject.includes('Upcoming renewal'),
        ),
      ).toBe(true);
    });
  });

  it('enters a 7-day grace period, suspends, then recovers from invoice.update', async () => {
    const session = await signup();
    const active = await activate(session);
    const provider = providerPayload(
      active.checkout,
      active.provider,
      session.orgId,
    );

    await billingWebhook({
      event: 'invoice.payment_failed',
      data: { ...provider, id: `failed_${seq()}` },
    }).expect(200);

    await eventually(async () => {
      const overview = await dash('get', '/billing', session).expect(200);
      expect(overview.body.data.subscription.status).toBe('past_due');
      expect(overview.body.data.subscription.graceEndsAt).toBeTruthy();
      expect(overview.body.data.entitlements['locations.max']).toBe(10);
    });
    await eventually(async () => {
      expect(
        sentTo(active.checkout.email).some(({ subject }) =>
          subject.includes('Payment failed'),
        ),
      ).toBe(true);
    });

    const failedInvoiceId = `invoice_update_failed_${seq()}`;
    await billingWebhook({
      event: 'invoice.update',
      data: {
        ...provider,
        id: failedInvoiceId,
        status: 'failed',
      },
    }).expect(200);
    await eventually(async () => {
      const result = await ctx.ownerPool.query<{ processed_at: Date | null }>(
        'select processed_at from billing_events where provider_event_id = $1',
        [failedInvoiceId],
      );
      expect(result.rows[0].processed_at).not.toBeNull();
    });
    expect(
      sentTo(active.checkout.email).filter(({ subject }) =>
        subject.includes('Payment failed'),
      ),
    ).toHaveLength(1);

    const overview = await dash('get', '/billing', session).expect(200);
    const subscriptionId = overview.body.data.subscription.id as string;
    await ctx.ownerPool.query(
      `update subscriptions set grace_ends_at = now() - interval '1 second' where id = $1`,
      [subscriptionId],
    );
    await ctx.app
      .get(BillingWebhooksService)
      .suspendIfStillPastDue(session.orgId, subscriptionId);

    await eventually(async () => {
      const suspended = await dash('get', '/billing', session).expect(200);
      expect(suspended.body.data.subscription.status).toBe('suspended');
      expect(suspended.body.data.entitlements).toEqual(BASIC_ENTITLEMENTS);
    });
    await eventually(async () => {
      expect(
        sentTo(active.checkout.email).some(({ subject }) =>
          subject.includes('subscription suspended'),
        ),
      ).toBe(true);
    });

    const nextPaymentDate = futureDate();
    await billingWebhook({
      event: 'invoice.update',
      data: {
        ...provider,
        id: `invoice_update_success_${seq()}`,
        status: 'success',
        paid_at: new Date().toISOString(),
        next_payment_date: nextPaymentDate.toISOString(),
      },
    }).expect(200);

    await eventually(async () => {
      const recovered = await dash('get', '/billing', session).expect(200);
      expect(recovered.body.data.subscription.status).toBe('active');
      expect(recovered.body.data.subscription.graceEndsAt).toBeNull();
      expect(recovered.body.data.entitlements['locations.max']).toBe(10);
      expect(recovered.body.data.subscription.nextPaymentDate).toBe(
        nextPaymentDate.toISOString(),
      );
    });
  });

  it('schedules and completes cancellation from subscription webhooks', async () => {
    const session = await signup();
    const active = await activate(session);
    const provider = providerPayload(
      active.checkout,
      active.provider,
      session.orgId,
    );

    await billingWebhook({
      event: 'subscription.not_renew',
      data: { ...provider, id: `not_renew_${seq()}` },
    }).expect(200);

    await eventually(async () => {
      const overview = await dash('get', '/billing', session).expect(200);
      expect(overview.body.data.subscription.cancelAtPeriodEnd).toBe(true);
    });
    await eventually(async () => {
      expect(
        sentTo(active.checkout.email).some(({ subject }) =>
          subject.includes('subscription will end'),
        ),
      ).toBe(true);
    });

    await billingWebhook({
      event: 'subscription.disable',
      data: { ...provider, id: `disable_${seq()}`, status: 'cancelled' },
    }).expect(200);

    await eventually(async () => {
      const overview = await dash('get', '/billing', session).expect(200);
      expect(overview.body.data.subscription.status).toBe('cancelled');
      expect(overview.body.data.entitlements).toEqual(BASIC_ENTITLEMENTS);
    });
    await eventually(async () => {
      expect(
        sentTo(active.checkout.email).some(({ subject }) =>
          subject.includes('subscription cancelled'),
        ),
      ).toBe(true);
    });
  });

  it('supports manage link, manage email and pay-now', async () => {
    const session = await signup();
    const active = await activate(session);

    const link = await dash('get', '/billing/manage-link', session).expect(200);
    expect(link.body.data.link).toBe(
      `https://paystack.com/manage/${active.provider.subscriptionCode}`,
    );

    await dash('post', '/billing/manage-email', session).expect(200);
    expect(paystack.manageEmails).toContain(active.provider.subscriptionCode);

    const provider = providerPayload(
      active.checkout,
      active.provider,
      session.orgId,
    );
    await billingWebhook({
      event: 'invoice.payment_failed',
      data: { ...provider, id: `failed_${seq()}` },
    }).expect(200);
    await eventually(async () => {
      const overview = await dash('get', '/billing', session).expect(200);
      expect(overview.body.data.subscription.status).toBe('past_due');
    });

    const paid = await dash('post', '/billing/pay-now', session).expect(200);
    expect(paid.body.data.authorizationUrl).toContain('checkout.paystack.com');
    const { reference } = paid.body.data as { reference: string };
    expect(paystack.transactions.get(reference)!.channels).toEqual(['card']);

    // Nothing is cancelled until it is paid, so leaving checkout and coming back works.
    const old = {
      code: active.provider.subscriptionCode,
      token: active.provider.emailToken,
    };
    expect(paystack.disabledSubscriptions).not.toContainEqual(old);
    await dash('post', '/billing/pay-now', session).expect(200);

    await billingWebhook(
      chargeEvent(active.checkout, active.provider, session.orgId, reference),
    ).expect(200);

    await eventually(async () => {
      const overview = await dash('get', '/billing', session).expect(200);
      expect(overview.body.data.subscription.status).toBe('active');
      expect(overview.body.data.entitlements['locations.max']).toBe(10);
    });
    expect(paystack.disabledSubscriptions).toContainEqual(old);
  });

  it('tells each cinema on the list that its card is expiring', async () => {
    const cinemas: Awaited<ReturnType<typeof activate>>[] = [];
    for (let i = 0; i < 2; i++) {
      cinemas.push(await activate(await signup(), 'basic_monthly'));
    }
    const replacedCode = `sub_old_${seq()}`;
    const listed = (expiry: string) => ({
      event: 'subscription.expiring_cards',
      data: [
        ...cinemas.map(({ checkout, provider }) => ({
          expiry_date: expiry,
          subscription: { subscription_code: provider.subscriptionCode },
          customer: {
            email: checkout.email,
            customer_code: provider.customerCode,
          },
        })),
        // Replaced since, so its card no longer matters.
        {
          expiry_date: expiry,
          subscription: { subscription_code: replacedCode },
          customer: {
            email: cinemas[0].checkout.email,
            customer_code: cinemas[0].provider.customerCode,
          },
        },
      ],
    });
    const warnings = () =>
      cinemas.map(
        ({ checkout }) =>
          sentTo(checkout.email).filter(({ text }) =>
            text.includes('about to expire'),
          ).length,
      );
    const isDone = async (count: number) => {
      const { rows } = await ctx.ownerPool.query<{ done: number }>(
        `select count(*)::int as done from billing_events
         where event_type = 'subscription.expiring_cards'
           and processed_at is not null`,
      );
      expect(rows[0].done).toBe(count);
    };

    // Resent by Paystack: still one email each.
    await billingWebhook(listed('12/2026')).expect(200);
    await billingWebhook(listed('12/2026')).expect(200);
    await eventually(() => isDone(3));
    expect(warnings()).toEqual([1, 1]);

    await billingWebhook(listed('06/2029')).expect(200);
    await eventually(() => isDone(6));
    expect(warnings()).toEqual([2, 2]);
  });

  it('upgrades to a higher plan and disables the superseded subscription', async () => {
    const session = await signup();
    const active = await activate(session, 'basic_monthly');
    const pro = await planDetails('pro_monthly');

    const res = await dash('post', '/billing/upgrade', session)
      .send({ planId: pro.id })
      .expect(201);
    const checkout = {
      planId: pro.id,
      planCode: pro.plan_code,
      email: active.checkout.email,
      reference: res.body.data.reference as string,
      authorizationUrl: res.body.data.authorizationUrl as string,
    };
    const provider = {
      ...active.provider,
      subscriptionCode: `sub_up_${seq()}`,
      emailToken: `tok_up_${seq()}`,
    };

    await billingWebhook(
      chargeEvent(checkout, provider, session.orgId, checkout.reference),
    ).expect(200);
    await billingWebhook(
      subscriptionCreateEvent(checkout, provider, session.orgId, futureDate()),
    ).expect(200);

    await eventually(async () => {
      const overview = await dash('get', '/billing', session).expect(200);
      expect(overview.body.data.subscription.plan.key).toBe('pro_monthly');
      expect(overview.body.data.entitlements['locations.max']).toBe(10);
      // charge.success already switches the plan; the old subscription is only disabled by the
      // later subscription.create job.
      expect(paystack.disabledSubscriptions.map((s) => s.code)).toContain(
        active.provider.subscriptionCode,
      );
    });
  });

  describe('replacing a subscription', () => {
    /** Pays through a checkout, whose events arrive in either order. */
    const pay = async (
      session: { accessToken: string; orgId: string },
      reference: string,
      key: string,
      order: 'charge first' | 'subscription first',
      customerCode: string,
    ) => {
      const plan = await planDetails(key);
      const checkout = {
        planId: plan.id,
        planCode: plan.plan_code,
        email: paystack.transactions.get(reference)!.email,
        reference,
        authorizationUrl: '',
      };
      const provider = { ...providerDetails(), customerCode };
      const events = [
        chargeEvent(checkout, provider, session.orgId),
        subscriptionCreateEvent(
          checkout,
          provider,
          session.orgId,
          futureDate(),
        ),
      ];
      if (order === 'subscription first') events.reverse();
      for (const event of events) {
        await billingWebhook(event).expect(200);
        await processed(event.data.id);
      }
      return provider;
    };
    const linked = async (orgId: string) =>
      (
        await ctx.ownerPool.query<{ code: string; token: string }>(
          `select provider_subscription_code as code, provider_email_token as token
           from subscriptions where organization_id = $1`,
          [orgId],
        )
      ).rows;
    const disabledTimes = (code: string) =>
      paystack.disabledSubscriptions.filter((s) => s.code === code).length;

    it.each(['charge first', 'subscription first'] as const)(
      'cancels the old one on an upgrade, %s',
      async (order) => {
        const session = await signup();
        const { provider: old } = await activate(session, 'basic_monthly');
        const { id } = await planDetails('pro_monthly');
        const res = await dash('post', '/billing/upgrade', session)
          .send({ planId: id })
          .expect(201);
        const provider = await pay(
          session,
          res.body.data.reference as string,
          'pro_monthly',
          order,
          old.customerCode,
        );

        expect(disabledTimes(old.subscriptionCode)).toBe(1);
        expect(disabledTimes(provider.subscriptionCode)).toBe(0);
        expect(await linked(session.orgId)).toEqual([
          { code: provider.subscriptionCode, token: provider.emailToken },
        ]);
        const { body } = await dash('get', '/billing', session).expect(200);
        expect(body.data.subscription).toMatchObject({
          status: 'active',
          cancelAtPeriodEnd: false,
          plan: { key: 'pro_monthly' },
        });
      },
    );

    it.each(['charge first', 'subscription first'] as const)(
      'also when the billing email changed, %s',
      async (order) => {
        const session = await signup();
        const { provider: old } = await activate(session, 'basic_monthly');
        const { id } = await planDetails('pro_monthly');
        const res = await dash('post', '/billing/upgrade', session)
          .send({ planId: id, billingEmail: billingEmail() })
          .expect(201);
        const provider = await pay(
          session,
          res.body.data.reference as string,
          'pro_monthly',
          order,
          `cus_new_${seq()}`,
        );
        expect(disabledTimes(old.subscriptionCode)).toBe(1);
        expect(await linked(session.orgId)).toEqual([
          { code: provider.subscriptionCode, token: provider.emailToken },
        ]);
      },
    );

    it.each(['charge first', 'subscription first'] as const)(
      'links the new one after a missed payment or an ended plan, %s',
      async (order) => {
        const session = await signup();
        const { provider: old } = await activate(session);
        const { customerCode } = old;
        const setStatus = (status: string) =>
          ctx.ownerPool.query(
            'update subscriptions set status = $2 where organization_id = $1',
            [session.orgId, status],
          );

        await setStatus('past_due');
        const paid = await dash('post', '/billing/pay-now', session).expect(
          200,
        );
        const second = await pay(
          session,
          paid.body.data.reference as string,
          'pro_monthly',
          order,
          customerCode,
        );
        expect((await linked(session.orgId))[0].code).toBe(
          second.subscriptionCode,
        );

        await setStatus('cancelled');
        await clearBillingCaches(session.orgId);
        const { reference } = await startCheckout(session);
        const third = await pay(
          session,
          reference,
          'pro_monthly',
          order,
          customerCode,
        );
        expect(await linked(session.orgId)).toEqual([
          { code: third.subscriptionCode, token: third.emailToken },
        ]);
      },
    );

    it('waits for Paystack when the old one cannot be cancelled yet', async () => {
      const session = await signup();
      const { provider: old } = await activate(session, 'basic_monthly');
      const { id, plan_code } = await planDetails('pro_monthly');
      const res = await dash('post', '/billing/upgrade', session)
        .send({ planId: id })
        .expect(201);
      const charge = chargeEvent(
        {
          planId: id,
          planCode: plan_code,
          email: billingEmail(),
          reference: res.body.data.reference as string,
          authorizationUrl: '',
        },
        old,
        session.orgId,
      );
      const isProcessed = async () =>
        (
          await ctx.ownerPool.query<{ done: boolean }>(
            `select processed_at is not null as done from billing_events
             where provider_event_id = $1`,
            [charge.data.id],
          )
        ).rows[0].done;

      paystack.disableDown = true;
      try {
        await billingWebhook(charge).expect(200);
        await new Promise((resolve) => setTimeout(resolve, 1_000));
        expect(await isProcessed()).toBe(false);
      } finally {
        paystack.disableDown = false;
      }
      // The first retry comes after 5 seconds.
      const deadline = Date.now() + 12_000;
      while (!(await isProcessed()) && Date.now() < deadline) {
        await new Promise((resolve) => setTimeout(resolve, 200));
      }
      expect(await isProcessed()).toBe(true);
      expect(disabledTimes(old.subscriptionCode)).toBe(1);
      const { body } = await dash('get', '/billing', session).expect(200);
      expect(body.data.subscription.plan.key).toBe('pro_monthly');
    }, 30_000);

    it('ignores what Paystack still says about the old one', async () => {
      const session = await signup();
      const { checkout, provider: old } = await activate(
        session,
        'basic_monthly',
      );
      const pro = await planDetails('pro_monthly');
      const res = await dash('post', '/billing/upgrade', session)
        .send({ planId: pro.id })
        .expect(201);
      const upgrade = {
        ...checkout,
        planId: pro.id,
        planCode: pro.plan_code,
        reference: res.body.data.reference as string,
      };
      const charge = chargeEvent(upgrade, old, session.orgId);
      await billingWebhook(charge).expect(200);
      await processed(charge.data.id);

      const late = subscriptionCreateEvent(
        checkout,
        old,
        session.orgId,
        futureDate(),
      );
      const about = { ...late.data, created_at: undefined };
      for (const event of [
        { event: 'subscription.not_renew', data: about },
        { event: 'subscription.disable', data: about },
        late,
      ]) {
        const id = `late_${seq()}`;
        await billingWebhook({ ...event, data: { ...event.data, id } }).expect(
          200,
        );
        await processed(id);
      }
      const { body } = await dash('get', '/billing', session).expect(200);
      expect(body.data.subscription).toMatchObject({
        status: 'active',
        cancelAtPeriodEnd: false,
        plan: { key: 'pro_monthly' },
      });
      expect((await linked(session.orgId))[0].code).toBeNull();
    });
  });

  it('blocks a downgrade until usage fits, then schedules it at period end', async () => {
    const session = await signup();
    const active = await activate(session, 'pro_monthly');
    const basic = await planDetails('basic_monthly');

    const locationIds: string[] = [];
    for (let i = 1; i <= 4; i++) {
      const created = await dash('post', '/locations', session, 'test')
        .send(location(`Location ${i}`))
        .expect(201);
      locationIds.push(created.body.data.id as string);
    }

    const blocked = await dash('post', '/billing/downgrade', session)
      .send({ planId: basic.id })
      .expect(409);
    expect(blocked.body.error.code).toBe('downgrade_blocked');
    expect(blocked.body.error.details.violations).toContainEqual(
      expect.objectContaining({
        key: 'locations.max',
        limit: 3,
        current: 4,
      }),
    );

    await dash('post', `/locations/${locationIds[0]}/archive`, session).expect(
      200,
    );

    const scheduled = await dash('post', '/billing/downgrade', session)
      .send({ planId: basic.id })
      .expect(201);
    expect(scheduled.body.data.pendingPlanId).toBe(basic.id);
    expect(paystack.scheduledSubscriptions).toContainEqual(
      expect.objectContaining({
        customer: active.provider.customerCode,
        plan: basic.plan_code,
        authorization: active.provider.authorizationCode,
      }),
    );
    expect(paystack.disabledSubscriptions.map((s) => s.code)).toContain(
      active.provider.subscriptionCode,
    );

    const overlooking = await dash('get', '/billing', session).expect(200);
    expect(overlooking.body.data.subscription.pendingPlanId).toBe(basic.id);
    expect(overlooking.body.data.entitlements).toMatchObject({
      'locations.max': 3,
      // Already paid for until the switch.
      'tickets.monthly': 50_000,
      'reports.history_days': 730,
    });

    // Paystack may announce the new subscription long before it starts.
    const next = scheduledPlan(active, basic.plan_code);
    await billingWebhook(next.created).expect(200);
    await processed(next.created.data.id);
    const waiting = (await dash('get', '/billing', session).expect(200)).body
      .data;
    expect(waiting.subscription).toMatchObject({
      status: 'active',
      pendingPlanId: basic.id,
      plan: { key: 'pro_monthly' },
    });
    expect(waiting.entitlements['tickets.monthly']).toBe(50_000);

    // On the switch date the old one ends and the new one is paid for.
    await endPeriod(session.orgId);
    await billingWebhook({
      event: 'subscription.disable',
      data: {
        ...providerPayload(active.checkout, active.provider, session.orgId),
        id: `disable_${seq()}`,
      },
    }).expect(200);
    await billingWebhook(next.paid).expect(200);
    await processed(next.paid.data.id);
    const after = (await dash('get', '/billing', session).expect(200)).body
      .data;
    expect(after.subscription).toMatchObject({
      status: 'active',
      pendingPlanId: null,
      cancelAtPeriodEnd: false,
      plan: { key: 'basic_monthly' },
    });
    expect(
      sentTo(active.checkout.email).some(({ subject }) =>
        /cancelled|will end/.test(subject),
      ),
    ).toBe(false);

    // The new subscription is the linked one from here on.
    await dash('post', '/billing/cancel', session).expect(200);
    expect(paystack.disabledSubscriptions.at(-1)).toEqual({
      code: next.code,
      token: next.token,
    });
  });

  describe('moving to a smaller plan', () => {
    const schedule = async () => {
      const session = await signup();
      const active = await activate(session, 'pro_monthly');
      const basic = await planDetails('basic_monthly');
      await dash('post', '/billing/downgrade', session)
        .send({ planId: basic.id })
        .expect(201);
      const next = scheduledPlan(active, basic.plan_code);
      const subscription = async () =>
        (await dash('get', '/billing', session).expect(200)).body.data
          .subscription as object;
      return { session, active, next, subscription };
    };

    it('starts it when Paystack only announces it on the day', async () => {
      const { session, active, next, subscription } = await schedule();
      await endPeriod(session.orgId);
      const ended = {
        event: 'subscription.disable',
        data: {
          ...providerPayload(active.checkout, active.provider, session.orgId),
          id: `disable_${seq()}`,
        },
      };
      await billingWebhook(ended).expect(200);
      await processed(ended.data.id);
      expect(await subscription()).toMatchObject({ status: 'active' });
      await billingWebhook(next.created).expect(200);
      await processed(next.created.data.id);
      expect(await subscription()).toMatchObject({
        status: 'active',
        pendingPlanId: null,
        plan: { key: 'basic_monthly' },
      });
    });

    it('starts it unpaid when its first payment fails', async () => {
      const { session, next, subscription } = await schedule();
      await billingWebhook(next.created).expect(200);
      await processed(next.created.data.id);
      await endPeriod(session.orgId);
      const failed = {
        event: 'invoice.payment_failed',
        data: { ...next.paid.data, id: `failed_${seq()}`, status: 'failed' },
      };
      await billingWebhook(failed).expect(200);
      await processed(failed.data.id);
      expect(await subscription()).toMatchObject({
        status: 'past_due',
        pendingPlanId: null,
        plan: { key: 'basic_monthly' },
      });
    });

    it('drops it for an upgrade made in the meantime', async () => {
      const { session, active, next, subscription } = await schedule();
      await billingWebhook(next.created).expect(200);
      await processed(next.created.data.id);
      const annual = await planDetails('pro_annual');
      const event = subscriptionCreateEvent(
        { ...active.checkout, planId: annual.id, planCode: annual.plan_code },
        providerDetails(),
        session.orgId,
        futureDate(),
      );
      event.data.customer.customer_code = active.provider.customerCode;
      await billingWebhook(event).expect(200);
      await processed(event.data.id);
      expect(await subscription()).toMatchObject({
        pendingPlanId: null,
        plan: { key: 'pro_annual' },
      });
      expect(paystack.disabledSubscriptions).toContainEqual({
        code: next.code,
        token: next.token,
      });
    });
  });

  describe('on an Enterprise plan', () => {
    const add = async (
      orgId: string,
      code: string,
      amount: number,
      isOnSale = true,
    ) => {
      const { rows } = await ctx.ownerPool.query<{ id: string }>(
        `insert into plans (key, plan_code, name, tier, interval, organization_id, is_public,
           entitlements, amount, currency)
         select $1, $1, 'Enterprise', 'enterprise', interval, $2, $3, entitlements, $4, 'NGN'
         from plans where key = 'pro_monthly' returning id`,
        [code, orgId, isOnSale, amount],
      );
      return rows[0].id;
    };
    const overview = async (session: { accessToken: string }) =>
      (await dash('get', '/billing', session).expect(200)).body.data;

    afterEach(async () => {
      await ctx.ownerPool.query('truncate table subscriptions cascade');
      await resetPlans(ctx.ownerPool);
    });

    it('moves to a new price at the next renewal, on the same card', async () => {
      const [session, other] = [await signup(), await signup()];
      await add(session.orgId, 'PLN_ent_first', 60_000_000);
      await add(other.orgId, 'PLN_ent_other', 10_000_000);
      const active = await activate(session, 'PLN_ent_first');
      const early = await dash('post', '/billing/switch', session).expect(409);
      expect(early.body.error.code).toBe('plan_still_on_sale');

      await ctx.ownerPool.query(
        `update plans set is_public = false where key = 'PLN_ent_first'`,
      );
      const none = await dash('post', '/billing/switch', session).expect(409);
      expect(none.body.error.code).toBe('plan_not_available');

      const nextId = await add(session.orgId, 'PLN_ent_next', 70_000_000);
      const { body } = await dash('post', '/billing/switch', session).expect(
        200,
      );
      expect(body.data.pendingPlanId).toBe(nextId);
      expect(paystack.scheduledSubscriptions).toContainEqual({
        customer: active.provider.customerCode,
        plan: 'PLN_ent_next',
        authorization: active.provider.authorizationCode,
        startDate: body.data.startsAt as string,
      });

      const next = scheduledPlan(active, 'PLN_ent_next');
      await billingWebhook(next.created).expect(200);
      await processed(next.created.data.id);
      expect((await overview(session)).subscription).toMatchObject({
        isDiscontinued: false,
        pendingPlanId: nextId,
        plan: { amount: 60_000_000 },
      });
      await endPeriod(session.orgId);
      await billingWebhook(next.paid).expect(200);
      await processed(next.paid.data.id);
      expect((await overview(session)).subscription).toMatchObject({
        status: 'active',
        pendingPlanId: null,
        plan: { id: nextId, amount: 70_000_000 },
      });
    });
  });

  describe('on a discontinued plan', () => {
    const run = () => ctx.app.get(RetiredPlansService).run();
    const subjects = (email: string) =>
      sentTo(email).map(({ subject }) => subject);
    const discontinued = (email: string) =>
      sentTo(email).filter(({ text }) => text.includes('discontinued'));

    /** Retires Basic monthly, and puts another in its place. */
    const retire = async (replace = true, minutesAgo = 60) => {
      await ctx.ownerPool.query(
        `update plans set is_public = false, is_active = false,
           retired_at = now() - $1 * interval '1 minute' where key = 'basic_monthly'`,
        [minutesAgo],
      );
      if (!replace) return null;
      const { rows } = await ctx.ownerPool.query<{ id: string }>(
        `insert into plans (key, plan_code, name, tier, interval, entitlements, amount, currency)
         select 'basic_monthly_v2', 'PLN_basic_v2', 'Basic v2', tier, interval, entitlements, 8000000, 'NGN'
         from plans where key = 'basic_monthly' returning id`,
      );
      return rows[0].id;
    };
    const renewsIn = (orgId: string, days: number) =>
      ctx.ownerPool.query(
        `update subscriptions set next_payment_date = now() + $2 * interval '1 day',
           current_period_end = now() + $2 * interval '1 day' where organization_id = $1`,
        [orgId, days],
      );
    const setStatus = (orgId: string, status: string) =>
      ctx.ownerPool.query(
        `update subscriptions set status = $2, grace_ends_at = now() + interval '5 days'
         where organization_id = $1`,
        [orgId, status],
      );
    const overview = async (session: { accessToken: string }) =>
      (await dash('get', '/billing', session).expect(200)).body.data;
    const isDisabled = (code: string) =>
      paystack.disabledSubscriptions.some((s) => s.code === code);

    afterEach(async () => {
      await ctx.ownerPool.query('truncate table subscriptions cascade');
      await resetPlans(ctx.ownerPool);
    });

    it('tells the billing email once, reminds it, then cancels before renewal', async () => {
      const session = await signup();
      const { checkout, provider } = await activate(session, 'basic_monthly');
      await retire();

      await run();
      await run();
      expect(discontinued(checkout.email)).toHaveLength(1);
      expect(discontinued(checkout.email)[0].text).toContain(
        'Switch to the current plan, ₦80,000 a month,',
      );
      expect((await overview(session)).subscription.isDiscontinued).toBe(true);

      await renewsIn(session.orgId, 2.5);
      // The first email went out before the last three days began.
      await ctx.ownerPool.query(
        `update subscriptions set discontinued_email_at = now() - interval '20 days'
         where organization_id = $1`,
        [session.orgId],
      );
      await ctx.ownerPool.query(
        `update plans set retired_at = now() - interval '21 days' where key = 'basic_monthly'`,
      );
      await run();
      await run();
      expect(
        subjects(checkout.email).filter((s) => s.includes('plan ends soon')),
      ).toHaveLength(1);
      expect(isDisabled(provider.subscriptionCode)).toBe(false);

      await renewsIn(session.orgId, 0.9);
      await run();
      await run();
      expect(
        paystack.disabledSubscriptions.filter(
          (s) => s.code === provider.subscriptionCode,
        ),
      ).toEqual([
        { code: provider.subscriptionCode, token: provider.emailToken },
      ]);
      // It works until the time that was paid for runs out.
      expect((await overview(session)).subscription).toMatchObject({
        status: 'active',
        cancelAtPeriodEnd: true,
      });

      const event = providerPayload(checkout, provider, session.orgId);
      await billingWebhook({
        event: 'subscription.not_renew',
        data: { ...event, id: `not_renew_${seq()}` },
      }).expect(200);
      await billingWebhook({
        event: 'subscription.disable',
        data: { ...event, id: `disable_${seq()}` },
      }).expect(200);
      await eventually(async () => {
        expect(subjects(checkout.email).at(-1)).toContain('Live sales are off');
        expect((await overview(session)).subscription.status).toBe('cancelled');
      });
      expect(subjects(checkout.email).join()).not.toMatch(/will end|cancelled/);
    });

    it('waits before telling anyone, and leaves hidden plans to renew', async () => {
      const session = await signup();
      const { checkout, provider } = await activate(session, 'basic_monthly');
      await renewsIn(session.orgId, 0.5);

      await retire(false, 5);
      await run();
      await ctx.ownerPool.query(
        `update plans set is_active = true, retired_at = null where key = 'basic_monthly'`,
      );
      await run();
      expect(discontinued(checkout.email)).toHaveLength(0);
      expect(isDisabled(provider.subscriptionCode)).toBe(false);
      expect((await overview(session)).subscription.isDiscontinued).toBe(false);
    });

    it('switches at renewal on the same card, and is left alone after that', async () => {
      const session = await signup();
      const active = await activate(session, 'basic_monthly');
      const { checkout, provider } = active;
      const early = await dash('post', '/billing/switch', session).expect(409);
      expect(early.body.error.code).toBe('plan_still_on_sale');

      await retire(false);
      const none = await dash('post', '/billing/switch', session).expect(409);
      expect(none.body.error.code).toBe('plan_not_available');
      await run();
      expect(discontinued(checkout.email)[0].text).toContain('See plans');

      const replacementId = await retire();
      const { body } = await dash('post', '/billing/switch', session).expect(
        200,
      );
      expect(body.data.pendingPlanId).toBe(replacementId);
      expect(paystack.scheduledSubscriptions).toContainEqual({
        customer: provider.customerCode,
        plan: 'PLN_basic_v2',
        authorization: provider.authorizationCode,
        startDate: body.data.startsAt as string,
      });
      expect(isDisabled(provider.subscriptionCode)).toBe(true);
      const again = await dash('post', '/billing/switch', session).expect(409);
      expect(again.body.error.code).toBe('plan_change_pending');

      const sent = sentTo(checkout.email).length;
      await renewsIn(session.orgId, 0.5);
      await run();
      expect(sentTo(checkout.email)).toHaveLength(sent);

      const next = scheduledPlan(active, 'PLN_basic_v2');
      await billingWebhook(next.created).expect(200);
      await processed(next.created.data.id);
      expect((await overview(session)).subscription).toMatchObject({
        isDiscontinued: true,
        pendingPlanId: replacementId,
      });
      await endPeriod(session.orgId);
      await billingWebhook(next.paid).expect(200);
      await eventually(async () => {
        const { subscription } = await overview(session);
        expect(subscription).toMatchObject({
          isDiscontinued: false,
          pendingPlanId: null,
          plan: { id: replacementId },
        });
      });
    });

    it('can still be switched once cancelled in Paystack', async () => {
      const session = await signup();
      const { provider } = await activate(session, 'basic_monthly');
      await retire();
      await renewsIn(session.orgId, 0.5);
      await run();
      await dash('post', '/billing/switch', session).expect(200);
      expect(
        paystack.disabledSubscriptions.filter(
          (s) => s.code === provider.subscriptionCode,
        ),
      ).toHaveLength(1);
    });

    it('pays for the replacement, not the old plan, after a missed payment', async () => {
      const session = await signup();
      const { checkout, provider } = await activate(session, 'basic_monthly');
      const planId = await retire();
      await setStatus(session.orgId, 'past_due');

      await run();
      expect(discontinued(checkout.email)).toHaveLength(1);
      expect(isDisabled(provider.subscriptionCode)).toBe(false);
      const refused = await dash('post', '/billing/pay-now', session).expect(
        409,
      );
      expect(refused.body.error.code).toBe('plan_discontinued');
      const unpaid = await dash('post', '/billing/switch', session).expect(409);
      expect(unpaid.body.error.code).toBe('subscription_unpaid');
      const paid = await dash('post', '/billing/upgrade', session)
        .send({ planId })
        .expect(201);
      expect(
        paystack.transactions.get(paid.body.data.reference as string)!.plan,
      ).toBe('PLN_basic_v2');

      await setStatus(session.orgId, 'suspended');
      await run();
      expect(isDisabled(provider.subscriptionCode)).toBe(true);
      expect(discontinued(checkout.email)).toHaveLength(1);
    });

    it('carries on when one cinema fails, and tries it again', async () => {
      const [first, second] = [await signup(), await signup()];
      const a = await activate(first, 'basic_monthly');
      const b = await activate(second, 'basic_monthly');
      await retire();
      ctx.platformMail.mockRejectedValueOnce(new Error('Resend is down'));

      await run();
      expect(
        discontinued(a.checkout.email).length +
          discontinued(b.checkout.email).length,
      ).toBe(2); // Counts the failed attempt.
      await run();
      expect(
        discontinued(a.checkout.email).length +
          discontinued(b.checkout.email).length,
      ).toBe(3);
    });
  });

  it('blocks live API use and new live keys without an active subscription', async () => {
    const session = await signup();
    await verify(session);
    await subscribe(session.orgId);
    const liveKey = await createApiKey(session, 'secret', 'live');

    await ctx.ownerPool.query(
      'delete from subscriptions where organization_id = $1',
      [session.orgId],
    );
    await clearBillingCaches(session.orgId);

    const blocked = await api('get', '/locations', liveKey).expect(402);
    expect(blocked.body.error.code).toBe('subscription_inactive');

    const key = await dash('post', '/api-keys', session, 'live')
      .send({ type: 'secret' })
      .expect(402);
    expect(key.body.error.code).toBe('subscription_inactive');

    // Test mode is never billing-gated.
    const testKey = await createApiKey(session, 'secret', 'test');
    await api('get', '/locations', testKey).expect(200);
  });

  it('rejects invalid billing webhook signatures and duplicate billing emails', async () => {
    const session = await signup();
    const checkout = await startCheckout(session);

    await http()
      .post('/webhooks/billing/paystack')
      .set('content-type', 'application/json')
      .set('x-paystack-signature', 'not-a-signature')
      .send(JSON.stringify({ event: 'charge.success', data: {} }))
      .expect(401);

    const other = await signup();
    const conflict = await dash('patch', '/organization', other)
      .send({ billingEmail: checkout.email })
      .expect(409);
    expect(conflict.body.error.code).toBe('billing_email_taken');
  });
});
