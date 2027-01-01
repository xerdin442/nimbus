import { DAY_MS } from '@src/common/util';
import { LOCATIONS, PASSWORD, PEOPLE, TIMEZONE } from '../seed/data';
import { seed } from '../seed/seed';
import { useE2eApp } from './utils/e2e-app';

const SEED_TIMEOUT_MS = 120_000;
const HISTORY_DAYS = 2;

/** `npm run db:seed`: the sample cinema works through the real API, and only it is replaced. */
describe('Sample cinema (e2e)', () => {
  const { ctx, http, dash, api, signup, location } = useE2eApp();

  const localDate = (days: number) =>
    new Intl.DateTimeFormat('en-CA', { timeZone: TIMEZONE }).format(
      new Date(Date.now() + days * DAY_MS),
    );
  const signIn = async ({ email }: { email: string }) => {
    const res = await http()
      .post('/auth/login')
      .send({ email, password: PASSWORD })
      .expect(200);
    return { accessToken: res.body.data.tokens.accessToken as string };
  };
  const locationIds = async (key: string) => {
    const res = await api('get', '/locations', key).expect(200);
    return (res.body.data as { id: string }[]).map(({ id }) => id);
  };

  let keys: Awaited<ReturnType<typeof seed>>;

  beforeAll(async () => {
    keys = await seed(ctx.app, HISTORY_DAYS);
  }, SEED_TIMEOUT_MS);

  it('signs in everyone, with staff kept to their location', async () => {
    const counts: number[] = [];
    for (const person of Object.values(PEOPLE)) {
      const res = await dash('get', '/locations', await signIn(person));
      counts.push((res.body.data as unknown[]).length);
    }
    expect(counts).toEqual([LOCATIONS.length, LOCATIONS.length, 1]);
  });

  it('gives the storefront showtimes to sell, up to the drafts', async () => {
    const [locationId] = await locationIds(keys.publishableKey);
    const showtimesOn = async (days: number) => {
      const res = await api(
        'get',
        `/locations/${locationId}/showtimes?date=${localDate(days)}`,
        keys.publishableKey,
      ).expect(200);
      return (res.body.data as unknown[]).length;
    };
    expect(await showtimesOn(5)).toBe(6);
    expect(await showtimesOn(6)).toBe(0);
  });

  it('dates every sale and check-in in the past', async () => {
    const { rows } = await ctx.ownerPool.query(`
      select count(*)::int as sales,
        count(*) filter (where r.created_at > now() or r.refunded_at > now()
          or r.created_at > s.starts_at)::int as misdated,
        count(*) filter (where t.checked_in_at > now()
          or (t.checked_in_at is not null and s.starts_at > now()))::int as early
      from reservations r
        join showtimes s on s.id = r.showtime_id
        join tickets t on t.reservation_id = r.id`);
    expect(rows[0]).toMatchObject({ misdated: 0, early: 0 });
    expect((rows[0] as { sales: number }).sales).toBeGreaterThan(0);
  });

  it('fills the reports', async () => {
    const [locationId] = await locationIds(keys.publishableKey);
    const res = await dash(
      'get',
      `/reports/summary?locationId=${locationId}&startDate=${localDate(-HISTORY_DAYS)}&endDate=${localDate(0)}`,
      await signIn(PEOPLE.owner),
      'live',
    ).expect(200);
    expect(res.body.data.byDay).toHaveLength(HISTORY_DAYS + 1);
    expect(res.body.data.totals.revenue).toBeGreaterThan(0);
    expect(res.body.data.totals.concessions.netRevenue).toBeGreaterThan(0);
  });

  it(
    'replaces only the sample cinema when run again',
    async () => {
      const other = await signup();
      await dash('post', '/locations', other)
        .send(location('Filmhouse Lekki'))
        .expect(201);

      const { publishableKey } = await seed(ctx.app, 0);

      await api('get', '/locations', keys.publishableKey).expect(401);
      expect(await locationIds(publishableKey)).toHaveLength(LOCATIONS.length);
      const kept = await dash('get', '/locations', other).expect(200);
      expect(kept.body.data).toHaveLength(1);
    },
    SEED_TIMEOUT_MS,
  );
});
