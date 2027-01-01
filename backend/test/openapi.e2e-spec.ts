import Ajv2020 from 'ajv/dist/2020';
import addFormats from 'ajv-formats';
import type { OpenAPIObject } from '@nestjs/swagger';
import type { Response } from 'supertest';
import { SubscriptionsService } from '@src/billing/subscriptions.service';
import { MINUTE_MS } from '@src/common/util';
import { buildOpenApi } from '@src/docs/openapi';
import {
  WEBHOOK_EVENTS,
  type WebhookEventType,
} from '@src/webhooks/webhook-events';
import { eventually, useE2eApp, type Session } from './utils/e2e-app';

/** Real answers from the API must fit what its docs promise. */
describe('OpenAPI document (e2e)', () => {
  const {
    ctx,
    paystack,
    paystackWebhook,
    dash,
    api,
    signup,
    verify,
    connectPaystack,
    subscribe,
    createApiKey,
    location,
  } = useE2eApp();

  const PAYSTACK_KEY = 'sk_test_good';
  const customer = { name: 'Chioma Buyer', email: 'chioma@example.com' };
  const ajv = new Ajv2020({ strict: false, allErrors: true });
  addFormats(ajv);

  let document: OpenAPIObject;
  let owner: Session;
  let pk: string;
  let sk: string;
  let locationId: string;
  let snackId: string;
  let showtimeId: string;
  let seatIds: string[];

  const pointer = (...parts: string[]) =>
    parts
      .map((part) =>
        encodeURIComponent(part.replace(/~/g, '~0').replace(/\//g, '~1')),
      )
      .join('/');

  const expectToFit = (schemaPath: string, body: unknown) => {
    const validate = ajv.compile({ $ref: `nimbus#/${schemaPath}` });
    validate(body);
    expect(validate.errors ?? []).toEqual([]);
  };

  /** Checks `res` against the response its route documents, and returns its data. */
  const documented = (
    method: 'get' | 'post',
    path: string,
    res: Response,
  ): any => {
    const responses = document.paths[path][method]!.responses;
    const status = String(res.status);
    expect(Object.keys(responses)).toContain(status);

    const base = ['paths', path, method, 'responses', status, 'content'];
    expectToFit(pointer(...base, 'application/json', 'schema'), res.body);
    if (res.status >= 400) {
      const content = responses[status] as {
        content: Record<string, { examples: Record<string, unknown> }>;
      };
      expect(
        Object.keys(content.content['application/json'].examples),
      ).toContain(res.body.error.code);
    }
    return res.body.data;
  };

  const reserve = async (
    seats: string[],
    idempotencyKey?: string,
    concessions?: { itemId: string; quantity: number }[],
  ) => {
    const req = api('post', '/reservations', sk);
    if (idempotencyKey) req.set('idempotency-key', idempotencyKey);
    return documented(
      'post',
      '/reservations',
      await req.send({ showtimeId, seatIds: seats, customer, concessions }),
    );
  };

  beforeAll(async () => {
    document = buildOpenApi(ctx.app);
    ajv.addSchema(document, 'nimbus');

    owner = await signup();
    await verify(owner);
    await connectPaystack(owner, 'test', PAYSTACK_KEY);
    pk = await createApiKey(owner, 'publishable', 'test');
    sk = await createApiKey(owner, 'secret', 'test');

    const create = async (path: string, body: object) =>
      (await dash('post', path, owner, 'test').send(body).expect(201)).body.data
        .id as string;

    locationId = await create('/locations', location('Lekki'));
    snackId = await create('/concessions/items', {
      locationId,
      name: 'Popcorn',
      category: 'popcorn',
      price: 200000,
    });
    const screenId = await create(`/locations/${locationId}/screens`, {
      name: 'Screen 1',
    });
    await dash('put', `/screens/${screenId}/layout`, owner)
      .send({
        rows: 1,
        columns: 4,
        seats: [0, 1, 2, 3].map((column) => ({ row: 0, column })),
      })
      .expect(200);
    const movieId = await create('/movies', {
      title: 'Anikulapo',
      runtimeMinutes: 100,
    });
    showtimeId = await create('/showtimes', {
      screenId,
      movieId,
      startsAt: new Date(Date.now() + 30 * MINUTE_MS).toISOString(),
      prices: { standard: 300000 },
    });
    await dash(
      'post',
      `/showtimes/${showtimeId}/publish`,
      owner,
      'test',
    ).expect(200);
    await dash('post', '/webhooks/endpoints', owner, 'test')
      // Nothing listens here: the stored payloads are what's checked.
      .send({ url: 'http://127.0.0.1:9/hooks', events: WEBHOOK_EVENTS })
      .expect(201);
  });

  it('fits the catalogue', async () => {
    const read = async (path: string, url: string) =>
      documented('get', path, await api('get', url, pk));

    expect(await read('/locations', '/locations')).toHaveLength(1);
    expect(await read('/movies', '/movies')).toHaveLength(1);
    expect(
      await read(
        '/locations/{locationId}/movies',
        `/locations/${locationId}/movies`,
      ),
    ).toHaveLength(1);
    // The default day is the location's own, which a showtime near midnight falls outside of.
    const { startsAt } = await read(
      '/showtimes/{id}',
      `/showtimes/${showtimeId}`,
    );
    const day = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Africa/Lagos',
    }).format(new Date(startsAt as string));
    expect(
      await read(
        '/locations/{locationId}/showtimes',
        `/locations/${locationId}/showtimes?date=${day}`,
      ),
    ).toHaveLength(1);

    const menu = await read(
      '/locations/{locationId}/concessions',
      `/locations/${locationId}/concessions`,
    );
    expect(menu).toHaveLength(1);

    const map = await read(
      '/showtimes/{id}/seats',
      `/showtimes/${showtimeId}/seats`,
    );
    seatIds = (map.seats as { id: string }[]).map(({ id }) => id);
    expect(seatIds).toHaveLength(4);
  });

  it('fits a booking from hold to refund, and its webhooks', async () => {
    const held = await reserve([seatIds[0]], undefined, [
      { itemId: snackId, quantity: 2 },
    ]);
    expect(held.concessions.items).toHaveLength(1);
    const { reference }: { reference: string } = documented(
      'post',
      '/reservations/{id}/checkout',
      await api('post', `/reservations/${held.id}/checkout`, sk).send({
        callbackUrl: 'http://localhost:3002/paid',
      }),
    );
    await paystackWebhook(owner.orgId, 'test', PAYSTACK_KEY, {
      event: 'charge.success',
      data: {
        id: 7_000_000_001,
        status: 'success',
        reference,
        amount: paystack.transactions.get(reference)!.amount,
        currency: 'NGN',
        paid_at: new Date().toISOString(),
      },
    }).expect(200);

    const reload = async () =>
      documented(
        'get',
        '/reservations/{id}',
        await api('get', `/reservations/${held.id}`, sk),
      );
    await eventually(async () =>
      expect((await reload()).status).toBe('confirmed'),
    );
    const [ticket] = (await reload()).tickets;

    const qr = await api('get', `/tickets/${ticket.id}/qr`, sk).expect(200);
    expect(
      Object.keys(
        (
          document.paths['/tickets/{id}/qr'].get!.responses['200'] as {
            content: object;
          }
        ).content,
      ),
    ).toEqual([qr.headers['content-type']]);

    await dash('post', '/tickets/scan', owner, 'test')
      .send({ locationId, token: ticket.qrToken })
      .expect(200);
    await dash('post', `/reservations/${held.id}/refund`, owner, 'test')
      .send({})
      .expect(200);
    expect((await reload()).refund).not.toBeNull();

    const unpaid = await reserve([seatIds[1]]);
    documented(
      'post',
      '/reservations/{id}/cancel',
      await api('post', `/reservations/${unpaid.id}/cancel`, sk),
    );

    const events: WebhookEventType[] = [
      'reservation.confirmed',
      'reservation.cancelled',
      'reservation.refunded',
      'ticket.checked_in',
    ];
    await eventually(async () => {
      const { rows } = await ctx.ownerPool.query<{
        event: WebhookEventType;
        payload: { data: { reservation: { status?: string } } };
      }>('select event, payload from webhook_deliveries');
      expect(rows.map(({ event }) => event).sort()).toEqual([...events].sort());
      for (const { event, payload } of rows) {
        expectToFit(
          pointer(
            'webhooks',
            event,
            'post',
            'requestBody',
            'content',
            'application/json',
            'schema',
          ),
          payload,
        );
      }
    });
  });

  it('fits the errors, with their codes', async () => {
    const held = await reserve([seatIds[2]], 'hold-1');
    const code = (res: Response) => res.body.error.code as string;

    const taken = await api('post', '/reservations', sk).send({
      showtimeId,
      seatIds: [seatIds[2]],
      customer,
    });
    documented('post', '/reservations', taken);
    expect(code(taken)).toBe('seats_unavailable');

    const reused = await api('post', '/reservations', sk)
      .set('idempotency-key', 'hold-1')
      .send({ showtimeId, seatIds: [seatIds[3]], customer });
    documented('post', '/reservations', reused);
    expect(code(reused)).toBe('idempotency_key_reused');

    const publishable = await api('get', `/reservations/${held.id}`, pk);
    documented('get', '/reservations/{id}', publishable);
    expect(code(publishable)).toBe('secret_key_required');

    const malformed = await api('get', '/showtimes/not-an-id', pk);
    documented('get', '/showtimes/{id}', malformed);
    expect(code(malformed)).toBe('Bad Request');

    const missing = await api('get', `/showtimes/${locationId}`, pk);
    documented('get', '/showtimes/{id}', missing);
    expect(code(missing)).toBe('Not Found');

    const unknownKey = await api('get', '/locations', 'nope');
    documented('get', '/locations', unknownKey);
    expect(code(unknownKey)).toBe('Unauthorized');

    // A live key outlives the plan it was made on.
    await subscribe(owner);
    const live = await createApiKey(owner, 'publishable', 'live');
    documented('get', '/locations', await api('get', '/locations', live));
    await ctx.ownerPool.query(
      'delete from subscriptions where organization_id = $1',
      [owner.orgId],
    );
    await ctx.app.get(SubscriptionsService).clear(owner.orgId);
    const unpaidLive = await api('get', '/locations', live);
    documented('get', '/locations', unpaidLive);
    expect(code(unpaidLive)).toBe('subscription_inactive');

    await api('post', `/reservations/${held.id}/cancel`, sk).expect(200);
    const again = await api('post', `/reservations/${held.id}/cancel`, sk);
    documented('post', '/reservations/{id}/cancel', again);
    expect(code(again)).toBe('reservation_not_cancellable');

    const notPayable = await api(
      'post',
      `/reservations/${held.id}/checkout`,
      sk,
    ).send({ callbackUrl: 'http://localhost:3002/paid' });
    documented('post', '/reservations/{id}/checkout', notPayable);
    expect(code(notPayable)).toBe('reservation_not_payable');
  });
});
