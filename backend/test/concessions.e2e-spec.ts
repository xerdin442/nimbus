import type { Job } from 'bullmq';
import { EXPIRE_JOB } from '@src/common/types/constants';
import type { ExpireReservationJob } from '@src/common/types/job';
import { MINUTE_MS } from '@src/common/util';
import { ReservationsProcessor } from '@src/reservations/reservations.processor';
import { eventually, useE2eApp, type Mode } from './utils/e2e-app';

/** Snacks over HTTP: the menu and its stock, orders with tickets and on their own, and reports. */
describe('Concessions (e2e)', () => {
  const {
    ctx,
    paystack,
    cloudinary,
    dash,
    api,
    signup,
    joinAs,
    verify,
    subscribe,
    connectPaystack,
    paystackWebhook,
    createApiKey,
    location,
    seq,
  } = useE2eApp();

  const POPCORN = 200_000;
  const HOT_DOG = 250_000;
  const SEAT = 300_000;

  /** A cinema with six seats in each mode, and a menu: popcorn isn't counted, hot dogs are. */
  const setupCinema = async (hotDogs = 3) => {
    const owner = await signup();
    await verify(owner);
    await subscribe(owner);
    const testKey = `sk_test_${seq()}good`;
    await connectPaystack(owner, 'test', testKey);

    const locationId = (
      await dash('post', '/locations', owner).send(location('Lekki'))
    ).body.data.id as string;
    const screenId = (
      await dash('post', `/locations/${locationId}/screens`, owner).send({
        name: 'Screen 1',
      })
    ).body.data.id as string;
    await dash('put', `/screens/${screenId}/layout`, owner)
      .send({
        rows: 1,
        columns: 6,
        seats: Array.from({ length: 6 }, (_, column) => ({ row: 0, column })),
      })
      .expect(200);

    const startsAt = new Date(Date.now() + 30 * MINUTE_MS);
    const open = async (mode: Mode) => {
      const movieId = (
        await dash('post', '/movies', owner, mode).send({
          title: 'Anikulapo',
          runtimeMinutes: 100,
        })
      ).body.data.id as string;
      const showtimeId = (
        await dash('post', '/showtimes', owner, mode)
          .send({
            screenId,
            movieId,
            startsAt: startsAt.toISOString(),
            prices: { standard: SEAT },
          })
          .expect(201)
      ).body.data.id as string;
      await dash(
        'post',
        `/showtimes/${showtimeId}/publish`,
        owner,
        mode,
      ).expect(200);
      const { seats } = (
        await dash('get', `/showtimes/${showtimeId}/seats`, owner, mode)
      ).body.data as { seats: { id: string }[] };

      const add = async (body: object) =>
        (
          await dash('post', '/concessions/items', owner, mode)
            .send({ locationId, ...body })
            .expect(201)
        ).body.data.id as string;
      return {
        showtimeId,
        seatIds: seats.map(({ id }) => id),
        popcorn: await add({
          name: 'Popcorn',
          category: 'popcorn',
          price: POPCORN,
        }),
        hotDog: await add({
          name: 'Hot dog',
          category: 'snacks',
          price: HOT_DOG,
          stockCount: hotDogs,
        }),
      };
    };

    return {
      owner,
      locationId,
      testKey,
      startsAt,
      test: await open('test'),
      live: await open('live'),
      pk: await createApiKey(owner, 'publishable', 'test'),
      sk: await createApiKey(owner, 'secret', 'test'),
    };
  };
  type Cinema = Awaited<ReturnType<typeof setupCinema>>;

  const line = (itemId: string, quantity = 1) => ({ itemId, quantity });

  const reserve = (
    cinema: Cinema,
    seat: number,
    concessions?: { itemId: string; quantity: number }[],
  ) =>
    api('post', '/reservations', cinema.sk).send({
      showtimeId: cinema.test.showtimeId,
      seatIds: [cinema.test.seatIds[seat]],
      customer: { name: 'Chioma Buyer', email: 'chioma@example.com' },
      concessions,
    });

  const stockOf = async (cinema: Cinema, mode: Mode = 'test') => {
    const { rows } = await ctx.ownerPool.query<{ stock_count: number }>(
      'select stock_count from concession_items where id = $1',
      [cinema[mode].hotDog],
    );
    return rows[0].stock_count;
  };

  const pay = async (cinema: Cinema, reservationId: string) => {
    const { reference } = (
      await api('post', `/reservations/${reservationId}/checkout`, cinema.sk)
        .send({ callbackUrl: 'http://localhost:3002/paid' })
        .expect(200)
    ).body.data as { reference: string };
    const { amount } = paystack.transactions.get(reference)!;
    const confirm = () =>
      paystackWebhook(cinema.owner.orgId, 'test', cinema.testKey, {
        event: 'charge.success',
        data: {
          id: 8_000_000_000 + seq(),
          status: 'success',
          reference,
          amount,
          currency: 'NGN',
          paid_at: new Date().toISOString(),
        },
      }).expect(200);
    return { reference, amount, confirm };
  };

  const statusOf = async (cinema: Cinema, id: string) =>
    (await api('get', `/reservations/${id}`, cinema.sk).expect(200)).body.data
      .status as string;

  const expire = async (cinema: Cinema, reservationId: string) => {
    await ctx.ownerPool.query(
      `update reservations set expires_at = now() - interval '1 minute' where id = $1`,
      [reservationId],
    );
    await ctx.ownerPool.query(
      `update showtime_seats set held_until = now() - interval '1 minute' where reservation_id = $1`,
      [reservationId],
    );
    await ctx.app.get(ReservationsProcessor).process({
      name: EXPIRE_JOB,
      data: { orgId: cinema.owner.orgId, livemode: false, reservationId },
    } as Job<ExpireReservationJob>);
    expect(await statusOf(cinema, reservationId)).toBe('expired');
  };

  describe('the menu', () => {
    let cinema: Cinema;
    beforeAll(async () => {
      cinema = await setupCinema();
    });

    it('is kept apart in each mode, and hides the counts from storefronts', async () => {
      const { data } = (
        await api(
          'get',
          `/locations/${cinema.locationId}/concessions`,
          cinema.pk,
        ).expect(200)
      ).body as { data: Record<string, unknown>[] };
      expect(data).toEqual([
        {
          id: cinema.test.popcorn,
          name: 'Popcorn',
          description: null,
          imageUrl: null,
          category: 'popcorn',
          price: POPCORN,
          currency: 'NGN',
          available: true,
        },
        expect.objectContaining({ id: cinema.test.hotDog }),
      ]);
      expect(data[1]).not.toHaveProperty('stockCount');
    });

    it('lets staff change stock at their location, and nothing else', async () => {
      const staff = await joinAs(cinema.owner, `staff${seq()}@example.com`, {
        locationIds: [cinema.locationId],
      });
      const item = `/concessions/items/${cinema.live.hotDog}`;
      const res = await dash('patch', `${item}/stock`, staff, 'live')
        .send({ stockCount: 10, previousStockCount: 3 })
        .expect(200);
      expect(res.body.data).toMatchObject({ stockCount: 10, available: true });
      await dash('patch', item, staff, 'live').send({ price: 1 }).expect(403);
      await dash('delete', item, staff, 'live').expect(403);
      await dash('patch', item, cinema.owner, 'live')
        .send({ price: HOT_DOG, stockCount: 99 })
        .expect(400);

      const elsewhere = (
        await dash('post', '/locations', cinema.owner).send(location('Ikeja'))
      ).body.data.id as string;
      const other = await joinAs(cinema.owner, `staff${seq()}@example.com`, {
        locationIds: [elsewhere],
      });
      await dash('patch', `${item}/stock`, other, 'live')
        .send({ isSoldOut: true })
        .expect(403);
    });

    it('gives items an image, and deletes the ones it replaces', async () => {
      const item = `/concessions/items/${cinema.test.popcorn}`;
      const upload = (session = cinema.owner, contentType = 'image/png') =>
        dash('post', `${item}/image`, session, 'test').attach(
          'file',
          Buffer.from('89504e470d0a1a0a', 'hex'),
          { filename: 'popcorn.png', contentType },
        );
      const staff = await joinAs(cinema.owner, `staff${seq()}@example.com`, {
        locationIds: [cinema.locationId],
      });
      await upload(staff).expect(403);
      await upload(cinema.owner, 'text/plain').expect(400);
      await dash('post', `${item}/image`, cinema.owner, 'live').expect(404);
      const ours = () =>
        cloudinary.uploads.filter(
          ({ folder }) =>
            folder === `nimbus/orgs/${cinema.owner.orgId}/concessions`,
        );
      expect(ours()).toEqual([]);

      await upload().expect(200);
      const replaced = await upload().expect(200);
      const [first, second] = ours();
      expect(replaced.body.data.imageUrl).toContain(second.publicId);
      expect(replaced.body.data).not.toHaveProperty('imagePublicId');
      expect(cloudinary.deleted).toContain(first.publicId);
      expect(cloudinary.deleted).not.toContain(second.publicId);

      const menu = await api(
        'get',
        `/locations/${cinema.locationId}/concessions`,
        cinema.pk,
      ).expect(200);
      expect(menu.body.data[0].imageUrl).toBe(replaced.body.data.imageUrl);

      const removed = await dash(
        'delete',
        `${item}/image`,
        cinema.owner,
        'test',
      ).expect(200);
      expect(removed.body.data.imageUrl).toBeNull();
      expect(cloudinary.deleted).toContain(second.publicId);

      const extra = (
        await dash('post', '/concessions/items', cinema.owner, 'test')
          .send({
            locationId: cinema.locationId,
            name: 'Nachos',
            category: 'snacks',
            price: 1,
          })
          .expect(201)
      ).body.data.id as string;
      await dash(
        'post',
        `/concessions/items/${extra}/image`,
        cinema.owner,
        'test',
      )
        .attach('file', Buffer.from('x'), {
          filename: 'n.webp',
          contentType: 'image/webp',
        })
        .expect(200);
      await dash(
        'delete',
        `/concessions/items/${extra}`,
        cinema.owner,
        'test',
      ).expect(204);
      expect(cloudinary.deleted).toContain(ours()[2].publicId);
    });

    it('refuses a stock count based on an old one', async () => {
      const stock = `/concessions/items/${cinema.test.hotDog}/stock`;
      const res = await dash('patch', stock, cinema.owner, 'test')
        .send({ stockCount: 20, previousStockCount: 5 })
        .expect(409);
      expect(res.body.error).toMatchObject({
        code: 'stock_changed',
        details: { stockCount: 3 },
      });
      await dash('patch', stock, cinema.owner, 'test')
        .send({ stockCount: 20 })
        .expect(400);
    });

    it('can stop counting, and sells out at 0 or by hand', async () => {
      const stock = `/concessions/items/${cinema.test.hotDog}/stock`;
      const set = async (body: object) =>
        (
          await dash('patch', stock, cinema.owner, 'test')
            .send(body)
            .expect(200)
        ).body.data as { available: boolean; stockCount: number | null };

      expect(await set({ stockCount: 0, previousStockCount: 3 })).toMatchObject(
        { available: false },
      );
      expect(
        await set({ stockCount: null, previousStockCount: 0 }),
      ).toMatchObject({ available: true, stockCount: null });
      expect(await set({ isSoldOut: true })).toMatchObject({
        available: false,
        stockCount: null,
      });
      const res = await reserve(cinema, 0, [line(cinema.test.hotDog)]).expect(
        409,
      );
      expect(res.body.error).toMatchObject({
        code: 'concessions_unavailable',
        details: { itemIds: [cinema.test.hotDog] },
      });
    });
  });

  describe('snacks with tickets', () => {
    let cinema: Cinema;
    beforeEach(async () => {
      cinema = await setupCinema();
    });

    it('are one payment, collected once, and refunded together', async () => {
      const { data: held } = (
        await reserve(cinema, 0, [
          line(cinema.test.popcorn, 2),
          line(cinema.test.hotDog),
        ]).expect(201)
      ).body;
      const snacks = 2 * POPCORN + HOT_DOG;
      expect(held).toMatchObject({
        total: SEAT + snacks,
        concessions: {
          total: snacks,
          collectedAt: null,
          items: [
            { name: 'Hot dog', price: HOT_DOG, quantity: 1 },
            { name: 'Popcorn', price: POPCORN, quantity: 2 },
          ],
        },
      });
      expect(await stockOf(cinema)).toBe(2);
      const collect = () =>
        dash(
          'post',
          `/concessions/orders/${held.concessions.id}/collect`,
          cinema.owner,
          'test',
        );
      await collect().expect(409);

      // Sold out after it was reserved: the order stands, at the price it was.
      const item = `/concessions/items/${cinema.test.popcorn}`;
      await dash('patch', `${item}/stock`, cinema.owner, 'test')
        .send({ isSoldOut: true })
        .expect(200);
      await dash('patch', item, cinema.owner, 'test')
        .send({ price: 1 })
        .expect(200);

      const payment = await pay(cinema, held.id as string);
      expect(payment.amount).toBe(SEAT + snacks);
      await payment.confirm();
      await eventually(async () =>
        expect(await statusOf(cinema, held.id as string)).toBe('confirmed'),
      );
      expect(await stockOf(cinema)).toBe(2);
      const { rows } = await ctx.ownerPool.query(
        'select intent, concession_order_id from payments where reservation_id = $1',
        [held.id],
      );
      expect(rows).toEqual([{ intent: 'ticket', concession_order_id: null }]);

      const attempts = await Promise.all([collect(), collect()]);
      expect(attempts.map(({ status }) => status).sort()).toEqual([200, 409]);

      const refunded = await dash(
        'post',
        `/reservations/${held.id}/refund`,
        cinema.owner,
        'test',
      )
        .send({})
        .expect(200);
      expect(refunded.body.data.refund.amount).toBe(SEAT + snacks);
      // Collected, so there's nothing to put back.
      expect(await stockOf(cinema)).toBe(2);
    });

    it('go back into stock when the reservation ends before they’re collected', async () => {
      const dogs = [line(cinema.test.hotDog, 3)];
      const cancelled = (await reserve(cinema, 0, dogs).expect(201)).body.data
        .id as string;
      expect(await stockOf(cinema)).toBe(0);
      await api('post', `/reservations/${cancelled}/cancel`, cinema.sk).expect(
        200,
      );
      expect(await stockOf(cinema)).toBe(3);

      const lapsed = (await reserve(cinema, 0, dogs).expect(201)).body.data
        .id as string;
      await expire(cinema, lapsed);
      expect(await stockOf(cinema)).toBe(3);

      const sold = await dash(
        'post',
        '/reservations/box-office',
        cinema.owner,
        'test',
      )
        .send({
          showtimeId: cinema.test.showtimeId,
          seatIds: [cinema.test.seatIds[0]],
          method: 'cash',
          concessions: dogs,
        })
        .expect(201);
      expect(sold.body.data.total).toBe(SEAT + 3 * HOT_DOG);
      expect(await stockOf(cinema)).toBe(0);
      await dash(
        'post',
        `/reservations/${sold.body.data.id}/refund`,
        cinema.owner,
        'test',
      )
        .send({})
        .expect(200);
      expect(await stockOf(cinema)).toBe(3);

      await reserve(cinema, 1, dogs).expect(201);
      await dash(
        'post',
        `/showtimes/${cinema.test.showtimeId}/cancel`,
        cinema.owner,
        'test',
      ).expect(200);
      await eventually(async () => expect(await stockOf(cinema)).toBe(3));
    });

    it('never sell the last one twice, and hold no seats when they fail', async () => {
      const attempts = await Promise.all(
        Array.from({ length: 6 }, (_, seat) =>
          reserve(cinema, seat, [line(cinema.test.hotDog)]),
        ),
      );
      const statuses = attempts.map(({ status }) => status).sort();
      expect(statuses).toEqual([201, 201, 201, 409, 409, 409]);
      expect(await stockOf(cinema)).toBe(0);
      const { rows } = await ctx.ownerPool.query(
        `select count(*)::int as held from showtime_seats where showtime_id = $1 and status = 'held'`,
        [cinema.test.showtimeId],
      );
      expect(rows[0]).toEqual({ held: 3 });
    });

    it('are taken again by a late payment, or all of it is refunded', async () => {
      const dogs = [line(cinema.test.hotDog, 2)];
      const first = (await reserve(cinema, 0, dogs).expect(201)).body.data
        .id as string;
      const firstPayment = await pay(cinema, first);
      await expire(cinema, first);
      await firstPayment.confirm();
      await eventually(async () =>
        expect(await statusOf(cinema, first)).toBe('confirmed'),
      );
      expect(await stockOf(cinema)).toBe(1);

      const second = (
        await reserve(cinema, 1, [line(cinema.test.hotDog)]).expect(201)
      ).body.data.id as string;
      const secondPayment = await pay(cinema, second);
      await expire(cinema, second);
      await dash('post', '/concessions/orders', cinema.owner, 'test')
        .send({
          locationId: cinema.locationId,
          items: [line(cinema.test.hotDog)],
          method: 'pos',
        })
        .expect(201);
      await secondPayment.confirm();
      await eventually(async () =>
        expect(paystack.refunds).toContainEqual(
          expect.objectContaining({ reference: secondPayment.reference }),
        ),
      );
      expect(await statusOf(cinema, second)).toBe('expired');
      // Its seat is free again too.
      await reserve(cinema, 1).expect(201);
    });

    it('can only come from the showtime’s own location and mode', async () => {
      await reserve(cinema, 0, [line(cinema.live.popcorn)]).expect(409);
      await reserve(cinema, 0, [
        line(cinema.test.popcorn),
        line(cinema.test.popcorn),
      ]).expect(400);
      await reserve(cinema, 0, [line(cinema.test.popcorn, 0)]).expect(400);
    });
  });

  describe('snacks on their own', () => {
    it('are a concession payment that touches no seats, and can be refunded', async () => {
      const cinema = await setupCinema();
      const sale = (
        await dash('post', '/concessions/orders', cinema.owner, 'live')
          .send({
            locationId: cinema.locationId,
            items: [line(cinema.live.popcorn), line(cinema.live.hotDog, 2)],
            method: 'cash',
          })
          .expect(201)
      ).body.data;
      const total = POPCORN + 2 * HOT_DOG;
      expect(sale).toMatchObject({
        code: expect.stringMatching(/^[2-9A-Z]{8}$/) as string,
        total,
        method: 'cash',
        refundedAt: null,
        collectedAt: expect.any(String) as string,
      });
      expect(await stockOf(cinema, 'live')).toBe(1);

      const { rows } = await ctx.ownerPool.query(
        'select intent, reservation_id from payments where concession_order_id = $1',
        [sale.id],
      );
      expect(rows).toEqual([{ intent: 'concession', reservation_id: null }]);

      const found = await dash(
        'get',
        '/concessions/orders',
        cinema.owner,
        'live',
      )
        .query({
          locationId: cinema.locationId,
          code: (sale.code as string).toLowerCase(),
        })
        .expect(200);
      expect(found.body.data).toEqual([sale]);

      const staff = await joinAs(cinema.owner, `staff${seq()}@example.com`, {
        locationIds: [cinema.locationId],
      });
      const refund = `/concessions/orders/${sale.id}/refund`;
      await dash('post', refund, staff, 'live').send({}).expect(403);
      const refunded = await dash('post', refund, cinema.owner, 'live')
        .send({ note: 'Cold' })
        .expect(200);
      expect(refunded.body.data.refund).toMatchObject({
        status: 'processed',
        amount: total,
      });
      await dash('post', refund, cinema.owner, 'live').send({}).expect(409);
      expect(await stockOf(cinema, 'live')).toBe(1);

      const log = await dash('get', '/activity', cinema.owner, 'live').expect(
        200,
      );
      expect(
        (log.body.data as { action: string }[]).map(({ action }) => action),
      ).toEqual(
        expect.arrayContaining(['concession.sold', 'concession.refunded']),
      );
    });

    it('must be for one thing: the database refuses a mix', async () => {
      const cinema = await setupCinema();
      const held = (await reserve(cinema, 0).expect(201)).body.data
        .id as string;
      await expect(
        ctx.ownerPool.query(
          `insert into payments (organization_id, livemode, intent, reservation_id, method, amount, currency, status)
           values ($1, false, 'concession', $2, 'cash', 1, 'NGN', 'succeeded')`,
          [cinema.owner.orgId, held],
        ),
      ).rejects.toThrow('payments_intent_check');
    });
  });

  it('keeps snacks out of ticket revenue in reports', async () => {
    const cinema = await setupCinema();
    const sell = async (seat: number) =>
      (
        await dash('post', '/reservations/box-office', cinema.owner, 'live')
          .send({
            showtimeId: cinema.live.showtimeId,
            seatIds: [cinema.live.seatIds[seat]],
            method: 'cash',
            concessions: [line(cinema.live.popcorn)],
          })
          .expect(201)
      ).body.data.id as string;
    await sell(0);
    const refunded = await sell(1);
    await dash('post', `/reservations/${refunded}/refund`, cinema.owner, 'live')
      .send({})
      .expect(200);
    await dash('post', '/concessions/orders', cinema.owner, 'live')
      .send({
        locationId: cinema.locationId,
        items: [line(cinema.live.hotDog)],
        method: 'pos',
      })
      .expect(201);

    const dateOf = (date: Date) =>
      new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(
        date,
      );
    const query = {
      locationId: cinema.locationId,
      startDate: dateOf(new Date()),
      // The showing can be after midnight.
      endDate: dateOf(cinema.startsAt),
    };
    const { totals, byDay, topMovies } = (
      await dash('get', '/reports/summary', cinema.owner)
        .query(query)
        .expect(200)
    ).body.data;
    expect(totals).toMatchObject({
      revenue: 2 * SEAT,
      refunds: SEAT,
      netRevenue: SEAT,
      concessions: {
        orders: 2,
        revenue: 2 * POPCORN + HOT_DOG,
        refunds: POPCORN,
        netRevenue: POPCORN + HOT_DOG,
      },
    });
    expect(topMovies[0].netRevenue).toBe(SEAT);
    expect(
      (byDay as { concessions: { netRevenue: number } }[]).reduce(
        (sum, day) => sum + day.concessions.netRevenue,
        0,
      ),
    ).toBe(POPCORN + HOT_DOG);
  });
});
