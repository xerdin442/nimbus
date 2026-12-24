import { ActivityProcessor } from '@src/activity/activity.processor';
import { DAY_MS } from '@src/common/util';
import { useE2eApp, type Mode, type Session } from './utils/e2e-app';

/**
 * Staff activity log over HTTP: which actions are recorded, who may read them, and how long they
 * are kept. Email retries and refunds the provider refuses are asserted in their own suites.
 */
describe('Activity log (e2e)', () => {
  const { ctx, seq, dash, signup, joinAs, subscribe, createApiKey, location } =
    useE2eApp();

  interface Activity {
    id: string;
    action: string;
    entity: string;
    entityId: string | null;
    locationId: string | null;
    metadata: Record<string, unknown>;
    user: { id: string; name: string; email: string } | null;
  }

  const activity = async (session: Session, query = '', mode: Mode = 'test') =>
    (await dash('get', `/activity${query}`, session, mode).expect(200)).body
      .data as Activity[];

  /** A location with a published test-mode showtime tomorrow, and its two sellable seats. */
  const setupShowtime = async (owner: Session, name: string) => {
    const locationId = (
      await dash('post', '/locations', owner).send(location(name)).expect(201)
    ).body.data.id as string;
    const screenId = (
      await dash('post', `/locations/${locationId}/screens`, owner)
        .send({ name: 'Screen 1' })
        .expect(201)
    ).body.data.id as string;
    await dash('put', `/screens/${screenId}/layout`, owner)
      .send({
        rows: 1,
        columns: 2,
        seats: [
          { row: 0, column: 0 },
          { row: 0, column: 1 },
        ],
      })
      .expect(200);
    const movieId = (
      await dash('post', '/movies', owner, 'test')
        .send({ title: 'Anikulapo', runtimeMinutes: 100 })
        .expect(201)
    ).body.data.id as string;
    const showtimeId = (
      await dash('post', '/showtimes', owner, 'test')
        .send({
          screenId,
          movieId,
          startsAt: new Date(Date.now() + DAY_MS).toISOString(),
          prices: { standard: 300000 },
        })
        .expect(201)
    ).body.data.id as string;
    await dash(
      'post',
      `/showtimes/${showtimeId}/publish`,
      owner,
      'test',
    ).expect(200);
    const seats = (
      await dash('get', `/showtimes/${showtimeId}/seats`, owner, 'test').expect(
        200,
      )
    ).body.data.seats as { id: string }[];
    return { locationId, showtimeId, seatIds: seats.map((s) => s.id) };
  };

  type Showtime = Awaited<ReturnType<typeof setupShowtime>>;

  const sell = async (session: Session, showtime: Showtime) =>
    (
      await dash('post', '/reservations/box-office', session, 'test')
        .send({
          showtimeId: showtime.showtimeId,
          seatIds: showtime.seatIds,
          method: 'cash',
        })
        .expect(201)
    ).body.data as { id: string; code: string };

  const age = (orgId: string, days: number) =>
    ctx.ownerPool.query(
      `update activity_logs set created_at = now() - make_interval(days => $2)
        where organization_id = $1`,
      [orgId, days],
    );

  it('records who sold, refunded and cancelled, once per successful action', async () => {
    const owner = await signup();
    const showtime = await setupShowtime(owner, 'Lekki');
    const staff = await joinAs(owner, `staff${seq()}@example.com`, {
      locationIds: [showtime.locationId],
    });

    const sale = await sell(staff, showtime);
    const refund = () =>
      dash('post', `/reservations/${sale.id}/refund`, owner, 'test').send({
        note: 'Projector fault',
      });
    await refund().expect(200);
    await refund().expect(409);
    await dash(
      'post',
      `/showtimes/${showtime.showtimeId}/cancel`,
      owner,
      'test',
    ).expect(200);

    const [cancelled, refunded, sold, ...rest] = await activity(owner);
    expect(rest).toHaveLength(0);
    expect(sold).toMatchObject({
      action: 'reservation.sold',
      entity: 'reservation',
      entityId: sale.id,
      locationId: showtime.locationId,
      metadata: {
        code: sale.code,
        seats: 2,
        total: 600000,
        currency: 'NGN',
        method: 'cash',
      },
      user: { id: staff.userId, email: staff.email },
    });
    expect(refunded).toMatchObject({
      action: 'reservation.refunded',
      entityId: sale.id,
      metadata: { code: sale.code, amount: 600000, note: 'Projector fault' },
      user: { email: owner.email },
    });
    expect(cancelled).toMatchObject({
      action: 'showtime.cancelled',
      entityId: showtime.showtimeId,
      metadata: { movieTitle: 'Anikulapo' },
    });

    // Filters, and the other mode sees nothing.
    expect(await activity(owner, `?userId=${staff.userId}`)).toHaveLength(1);
    expect(await activity(owner, '?action=showtime.cancelled')).toHaveLength(1);
    expect(await activity(owner, '', 'live')).toHaveLength(0);
  });

  it('records API key changes without the key', async () => {
    const owner = await signup();
    const key = await createApiKey(owner, 'secret', 'test');
    const [{ id }] = (await dash('get', '/api-keys', owner, 'test').expect(200))
      .body.data as { id: string }[];
    const rolled = (
      await dash('post', `/api-keys/${id}/roll`, owner, 'test').expect(200)
    ).body.data as { id: string; key: string; last4: string };
    await dash('delete', `/api-keys/${rolled.id}`, owner, 'test').expect(200);
    await dash('delete', `/api-keys/${rolled.id}`, owner, 'test').expect(404);

    const rows = await activity(owner);
    expect(rows.map((row) => row.action)).toEqual([
      'api_key.revoked',
      'api_key.rolled',
      'api_key.created',
    ]);
    expect(rows[1].metadata).toEqual({
      type: 'secret',
      last4: rolled.last4,
      replacedLast4: key.slice(-4),
    });
    expect(JSON.stringify(rows)).not.toContain(key);
    expect(JSON.stringify(rows)).not.toContain(rolled.key);
  });

  it('shows managers what their role and locations cover, and staff nothing', async () => {
    const owner = await signup();
    const lekki = await setupShowtime(owner, 'Lekki');
    const ikeja = await setupShowtime(owner, 'Ikeja');
    await createApiKey(owner, 'secret', 'test');
    await sell(owner, lekki);
    await sell(owner, ikeja);

    const scoped = await joinAs(owner, `manager${seq()}@example.com`, {
      role: 'manager',
      locationIds: [lekki.locationId],
    });
    const general = await joinAs(owner, `general${seq()}@example.com`, {
      role: 'manager',
    });
    const staff = await joinAs(owner, `staff${seq()}@example.com`);

    expect(await activity(owner)).toHaveLength(3);
    expect(
      (await activity(general)).map((row) => row.locationId).sort(),
    ).toEqual([lekki.locationId, ikeja.locationId].sort());
    expect((await activity(scoped)).map((row) => row.locationId)).toEqual([
      lekki.locationId,
    ]);
    await dash(
      'get',
      `/activity?locationId=${ikeja.locationId}`,
      scoped,
      'test',
    ).expect(403);
    await dash('get', '/activity', staff, 'test').expect(403);

    // Another org never sees any of it.
    expect(await activity(await signup())).toHaveLength(0);
  });

  it('hides rows past the plan retention, and deletes them only after a grace period', async () => {
    const basic = await signup();
    const pro = await signup();
    await subscribe(pro);
    for (const owner of [basic, pro]) {
      await createApiKey(owner, 'secret', 'test');
      await age(owner.orgId, 45);
    }
    const stored = async (owner: Session) =>
      (
        await ctx.ownerPool.query(
          'select 1 from activity_logs where organization_id = $1',
          [owner.orgId],
        )
      ).rowCount;
    const purge = () => ctx.app.get(ActivityProcessor).process();

    // Basic keeps 30 days, Pro 365.
    expect(await activity(basic)).toHaveLength(0);
    expect(await activity(pro)).toHaveLength(1);

    await purge();
    expect(await stored(basic)).toBe(1);

    await age(basic.orgId, 61);
    await age(pro.orgId, 61);
    await purge();
    expect(await stored(basic)).toBe(0);
    expect(await stored(pro)).toBe(1);
  });

  it('keeps paid-for history while a downgrade is only scheduled', async () => {
    const owner = await signup();
    await subscribe(owner);
    await ctx.ownerPool.query(
      `update subscriptions set pending_plan_id =
         (select id from plans where key = 'basic_monthly')
        where organization_id = $1`,
      [owner.orgId],
    );
    await createApiKey(owner, 'secret', 'test');
    await age(owner.orgId, 100);

    await ctx.app.get(ActivityProcessor).process();
    expect(await activity(owner)).toHaveLength(1);
  });
});
