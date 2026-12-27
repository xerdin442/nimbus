import { useE2eApp, type Mode, type Session } from './utils/e2e-app';

/**
 * Connecting a Paystack key adds Nimbus's webhook to the cinema's account and pings it. Online
 * payments stay blocked until a ping, signed with that mode's key, gets through.
 */
describe('Webhook setup (e2e)', () => {
  const { paystack, seq, dash, api, signup, connectPaystack, createApiKey } =
    useE2eApp();

  const newKey = (mode: Mode = 'test') => `sk_${mode}_${seq()}good`;

  const config = async (owner: Session, mode: Mode = 'test') =>
    (await dash('get', '/payments/config', owner, mode).expect(200)).body.data;

  const verify = (owner: Session, mode: Mode = 'test') =>
    dash('post', '/payments/config/webhooks/verify', owner, mode);

  const endpointsOf = (secretKey: string) =>
    paystack.webhookEndpoints.filter((item) => item.secretKey === secretKey);

  afterEach(() => {
    paystack.webhooksForbidden = false;
    paystack.webhooksBlocked = false;
  });

  it('adds the webhook and opens online payments when a key is connected', async () => {
    const owner = await signup();
    const key = newKey();

    const { body } = await connectPaystack(owner, 'test', key);

    expect(body.data.config).toMatchObject({
      status: 'verified',
      isWebhookVerified: true,
      webhookVerifiedAt: expect.any(String),
    });
    expect(endpointsOf(key)).toEqual([
      expect.objectContaining({
        webhook_url: `http://localhost:3000/webhooks/paystack/${owner.orgId}/test`,
        enabled: true,
        events: [
          'charge.success',
          'refund.pending',
          'refund.processing',
          'refund.needs-attention',
          'refund.processed',
          'refund.failed',
        ],
      }),
    ]);

    // The guard passes, so the (invalid) body is what gets rejected.
    const sk = await createApiKey(owner, 'secret', 'test');
    await api('post', '/reservations', sk).send({}).expect(400);
  });

  it('gives each mode its own webhook', async () => {
    const owner = await signup();
    const [testKey, liveKey] = [newKey(), newKey('live')];
    await connectPaystack(owner, 'test', testKey);
    expect(await config(owner, 'live')).toBeNull();
    await connectPaystack(owner, 'live', liveKey);

    expect(endpointsOf(testKey)[0].webhook_url).toMatch(/\/test$/);
    expect(endpointsOf(liveKey)[0].webhook_url).toMatch(/\/live$/);
    expect((await config(owner, 'live')).isWebhookVerified).toBe(true);
  });

  it('repairs the webhook it added before, wherever it is in the list', async () => {
    const owner = await signup();
    const key = newKey();
    for (let i = 0; i < 4; i++) {
      paystack.webhookEndpoints.push({
        secretKey: key,
        webhook_url_code: `WHK_other_${seq()}`,
        webhook_url: `https://other.example/${i}`,
        enabled: true,
        events: ['charge.failed'],
      });
    }
    await connectPaystack(owner, 'test', key);
    const own = endpointsOf(key)[4];
    Object.assign(own, { enabled: false, events: ['charge.success'] });

    await connectPaystack(owner, 'test', key);

    expect(endpointsOf(key)).toHaveLength(5);
    expect(own.enabled).toBe(true);
    expect(own.events).toContain('refund.processed');
    expect(endpointsOf(key)[0].events).toEqual(['charge.failed']);
  });

  it('keeps payments closed while Paystack can’t get through, then opens them on a retry', async () => {
    const owner = await signup();
    const key = newKey();
    const sk = await createApiKey(owner, 'secret', 'test');
    paystack.webhooksBlocked = true;

    await connectPaystack(owner, 'test', key);

    expect(await config(owner)).toMatchObject({
      status: 'verified',
      isWebhookVerified: false,
    });
    const blocked = await api('post', '/reservations', sk).send({}).expect(503);
    expect(blocked.body.error.code).toBe('payment_webhook_not_verified');
    const failed = await verify(owner).expect(502);
    expect(failed.body.error.code).toBe('payment_webhook_unreachable');

    paystack.webhooksBlocked = false;
    const { body } = await verify(owner).expect(200);

    expect(body.data.isWebhookVerified).toBe(true);
    expect(endpointsOf(key)).toHaveLength(1);
    await api('post', '/reservations', sk).send({}).expect(400);
  });

  it('keeps a working key when the account can’t manage webhooks', async () => {
    const owner = await signup();
    paystack.webhooksForbidden = true;
    await connectPaystack(owner, 'test', newKey());

    const { body } = await verify(owner).expect(422);

    expect(body.error).toMatchObject({
      code: 'payment_provider_rejected',
      message: expect.stringContaining('not available for this integration'),
    });
    expect(await config(owner)).toMatchObject({
      status: 'verified',
      isWebhookVerified: false,
    });
  });

  it('needs a connected key, and does nothing once it works', async () => {
    const owner = await signup();
    const early = await verify(owner).expect(409);
    expect(early.body.error.code).toBe('payment_config_not_verified');

    await connectPaystack(owner, 'test', newKey());
    paystack.webhooksBlocked = true;
    const { body } = await verify(owner).expect(200);
    expect(body.data.isWebhookVerified).toBe(true);
  });

  it('checks again after the key is replaced', async () => {
    const owner = await signup();
    await connectPaystack(owner, 'test', newKey());
    paystack.webhooksBlocked = true;
    await connectPaystack(owner, 'test', newKey());
    expect((await config(owner)).isWebhookVerified).toBe(false);
  });
});
