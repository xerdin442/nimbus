import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/lib/api';
import { request, setAccessToken } from '@/lib/api-client';
import { addDays, localDate } from '@/lib/schedule';
import type { BillingSample } from './billing';
import { DEMO_USERS } from './data';
import { resetMockData } from './server';
import type { SampleTicket } from './tickets';

const signIn = (role: keyof typeof DEMO_USERS) =>
  api.auth.login({ email: DEMO_USERS[role], password: 'anything at all' });
/** The demo starts on Pro. */
const onPlan = (sample: BillingSample) =>
  request('/demo/billing', { method: 'POST', body: { sample } });
const newLocation = {
  name: 'Lagoon Ikeja',
  address: '1 Allen Avenue',
  city: 'Lagos',
  timezone: 'Africa/Lagos',
};

// Goes through the real client, so the mock has to answer in the API's own shape.
beforeEach(() => {
  vi.stubGlobal('location', { pathname: '/demo' });
  vi.stubGlobal('fetch', () => {
    throw new Error('The mock must never use the network');
  });
  resetMockData();
  setAccessToken(null);
});

describe('mock API', () => {
  it('keeps people signed in until they sign out', async () => {
    await expect(api.auth.session()).resolves.toBeNull();
    await signIn('owner');
    setAccessToken(null);

    await expect(api.auth.session()).resolves.toMatchObject({
      user: { name: 'Ada Obi' },
      organization: { role: 'owner' },
    });
    await api.auth.logout();
    await expect(api.auth.session()).resolves.toBeNull();
  });

  it('gives a new account an empty cinema of its own', async () => {
    await api.auth.signup({
      name: 'Kofi',
      email: 'kofi@rex.example',
      password: 'correct horse',
      organization: { name: 'Rex', country: 'GH', currency: 'GHS' },
    });
    await expect(api.locations.list()).resolves.toEqual([]);
    await expect(api.locations.get('loc-lekki')).rejects.toMatchObject({
      status: 404,
    });
  });

  it('enforces roles and assigned locations', async () => {
    await signIn('manager');
    await expect(api.locations.create(newLocation)).rejects.toMatchObject({
      code: 'location_forbidden',
    });
    await expect(api.locations.get('loc-abuja')).rejects.toMatchObject({
      code: 'location_forbidden',
    });

    await signIn('staff');
    await expect(api.locations.list()).resolves.toHaveLength(1);
    await expect(
      api.screens.create('loc-lekki', { name: 'Screen 9' }),
    ).rejects.toMatchObject({ code: 'insufficient_role' });
  });

  it('stops at the plan’s location limit, and counts archived ones out', async () => {
    await signIn('owner');
    await onPlan('none');
    const { id } = await api.locations.create(newLocation);
    await expect(
      api.locations.setArchived('loc-abuja', false),
    ).rejects.toMatchObject({
      code: 'plan_limit_reached',
      details: { key: 'locations.max', limit: 3 },
    });

    await api.locations.setArchived(id, true);
    await expect(
      api.locations.setArchived('loc-abuja', false),
    ).resolves.toMatchObject({ archivedAt: null });
  });

  it('saves layouts as new versions, labelled like the API does', async () => {
    await signIn('owner');
    await expect(api.screens.layout('scr-surulere-2')).resolves.toBeNull();
    const save = () =>
      api.screens.saveLayout('scr-surulere-2', {
        rows: 2,
        columns: 3,
        seats: [
          { row: 1, column: 0, type: 'standard' },
          { row: 1, column: 2, type: 'vip' },
        ],
        skipRowLetters: ['A'],
      });

    await expect(save()).resolves.toMatchObject({
      version: 1,
      capacity: 2,
      seats: [
        { rowLabel: 'B', number: 1 },
        { rowLabel: 'B', number: 2, type: 'vip' },
      ],
    });
    await expect(save()).resolves.toMatchObject({ version: 2 });
  });

  it('keeps test and live movies apart, newest first', async () => {
    await signIn('manager');
    const input = {
      title: 'New one',
      runtimeMinutes: 90,
      synopsis: null,
      rating: null,
      language: null,
      genres: [],
      posterUrl: null,
      trailerUrl: null,
    };
    const { id } = await api.movies.create('test', input);
    const { data, meta } = await api.movies.list('test', false, 1);

    expect(data[0]).toMatchObject({ id, title: 'New one' });
    expect(meta).toMatchObject({ total: data.length, hasNextPage: false });
    await expect(api.movies.get('live', id)).rejects.toMatchObject({
      status: 404,
    });
    // Movies belong to every location, and this manager only has two.
    await expect(
      api.movies.setArchived('test', id, true),
    ).rejects.toMatchObject({ code: 'location_forbidden' });
  });

  it('imports a TMDB movie once', async () => {
    await signIn('owner');
    const [{ tmdbId }] = await api.movies.searchTmdb('test', 'NIGHT');
    const { id } = await api.movies.importFromTmdb('test', tmdbId);
    await expect(
      api.movies.importFromTmdb('test', tmdbId),
    ).rejects.toMatchObject({
      code: 'movie_already_imported',
      details: { movieId: id },
    });
  });

  it('has a programme today, whenever the demo is opened', async () => {
    await signIn('staff');
    const today = localDate('Africa/Lagos', new Date());
    const showings = await api.showtimes.list('test', 'loc-lekki', today);

    expect(showings.length).toBeGreaterThan(8);
    expect(showings.some(({ seats }) => seats.sold > 0)).toBe(true);
    const later = await api.showtimes.list(
      'test',
      'loc-lekki',
      addDays(today, 6),
    );
    expect(later.every(({ status }) => status === 'draft')).toBe(true);
  });

  it('keeps one film on a screen at a time and follows drafts through', async () => {
    await signIn('manager');
    const [movie] = (await api.movies.list('test', false, 1)).data;
    const input = {
      screenId: 'scr-lekki-1',
      movieId: movie.id,
      startsAt: new Date(Date.now() + 60 * 24 * 60 * 60_000).toISOString(),
      prices: { standard: 100, vip: 200, couple: 300, wheelchair: 100 },
    };
    const { id } = await api.showtimes.create('test', input);
    await expect(api.showtimes.create('test', input)).rejects.toMatchObject({
      code: 'showtime_overlap',
    });

    await api.showtimes.change('test', id, 'publish');
    await expect(api.showtimes.update('test', id, input)).rejects.toMatchObject(
      { code: 'showtime_not_draft' },
    );
    const { seats } = await api.showtimes.seats('test', id);
    expect(seats.every(({ available }) => available)).toBe(true);

    // Cancelling frees the screen.
    await api.showtimes.change('test', id, 'cancel');
    await expect(api.showtimes.create('test', input)).resolves.toBeTruthy();
  });

  it('finds a reservation, refunds it once and frees its seats', async () => {
    await signIn('manager');
    const { data, meta } = await api.reservations.list(
      'test',
      { status: 'confirmed' },
      1,
    );
    expect(meta.total).toBeGreaterThan(100);
    const { id, code, showtimeId } = data[0];
    const found = await api.reservations.list('test', { code }, 1);
    expect(found.data.map((item) => item.id)).toEqual([id]);

    const { seats } = await api.reservations.get('test', id);
    const before = await api.showtimes.get('test', showtimeId);
    const refunded = await api.reservations.refund('test', id);
    expect(refunded).toMatchObject({ status: 'refunded', seats: [] });
    expect(refunded.tickets).toHaveLength(seats.length);

    const after = await api.showtimes.get('test', showtimeId);
    expect(before.seats.sold - after.seats.sold).toBe(seats.length);
    await expect(api.reservations.refund('test', id)).rejects.toMatchObject({
      code: 'reservation_not_refundable',
    });
  });

  it('refunds online sales when a showtime is cancelled, not counter sales', async () => {
    await signIn('manager');
    const { data } = await api.reservations.list(
      'test',
      { status: 'confirmed' },
      1,
    );
    const { showtimeId } = data[0];
    await api.showtimes.change('test', showtimeId, 'cancel');
    const left = await api.reservations.list(
      'test',
      { showtimeId, status: 'confirmed' },
      1,
    );
    expect(left.data.every(({ channel }) => channel === 'box_office')).toBe(
      true,
    );
  });

  it('hides reservations at other locations from staff', async () => {
    await signIn('staff');
    const { data } = await api.reservations.list('test', {}, 1);
    expect(
      data.every(({ showtime }) => showtime.locationId === 'loc-lekki'),
    ).toBe(true);
    await expect(
      api.reservations.refund('test', data[0].id),
    ).rejects.toMatchObject({ code: 'insufficient_role' });
  });

  it('sells seats once, and finds the sale again', async () => {
    await signIn('staff');
    const tomorrow = addDays(localDate('Africa/Lagos', new Date()), 1);
    const [showtime] = await api.showtimes.list('test', 'loc-lekki', tomorrow);
    const { seats } = await api.showtimes.seats('test', showtime.id);
    const free = seats.filter(({ available }) => available).slice(0, 2);
    const input = {
      showtimeId: showtime.id,
      seatIds: free.map(({ id }) => id),
      method: 'cash',
      customer: { name: 'Walk-in Wale' },
    } as const;
    const sale = await api.reservations.sell('test', {
      ...input,
      seatIds: [...input.seatIds],
    });
    expect(sale).toMatchObject({ status: 'confirmed', channel: 'box_office' });
    expect(sale.tickets).toHaveLength(2);
    expect(sale.total).toBe(free[0].price + free[1].price);

    const after = await api.showtimes.get('test', showtime.id);
    expect(after.seats.sold).toBe(showtime.seats.sold + 2);
    const found = await api.reservations.list('test', { code: sale.code }, 1);
    expect(found.data.map(({ id }) => id)).toEqual([sale.id]);
    await expect(
      api.reservations.sell('test', {
        ...input,
        seatIds: [input.seatIds[0]],
      }),
    ).rejects.toMatchObject({
      code: 'seats_unavailable',
      details: { seatIds: [input.seatIds[0]] },
    });
  });

  it('lets each ticket in once, and gives the right answer for the rest', async () => {
    await signIn('staff');
    const samples = () =>
      request<SampleTicket[]>('/demo/tickets?locationId=loc-lekki', {
        mode: 'test',
      });
    const scan = (token: string) =>
      api.tickets.scan('test', { locationId: 'loc-lekki', token });
    const tickets = await samples();
    expect(tickets.map(({ result }) => result)).toEqual(
      expect.arrayContaining(['valid', 'not_today', 'wrong_location', 'void']),
    );
    for (const { result, qrToken } of tickets) {
      expect((await scan(qrToken)).result).toBe(result);
    }

    const { qrToken } = tickets.find(({ result }) => result === 'valid')!;
    const again = await scan(qrToken);
    expect(again.result).toBe('already_used');
    expect(again.ticket!.checkedInAt).not.toBeNull();
    const typed = { locationId: 'loc-lekki', code: again.ticket!.code };
    expect(await api.tickets.scan('test', typed)).toEqual(again);
    expect((await api.tickets.scan('live', typed)).result).toBe('wrong_mode');
    expect((await scan('tk1.test.made.up')).result).toBe('invalid');

    const { data } = await api.reservations.list(
      'test',
      { code: again.ticket!.reservationCode },
      1,
    );
    const { tickets: kept } = await api.reservations.get('test', data[0].id);
    expect(kept.find(({ id }) => id === again.ticket!.id)!.checkedInAt).toBe(
      again.ticket!.checkedInAt,
    );
  });

  it('reports live sales that add up, and only to managers', async () => {
    await signIn('owner');
    const today = localDate('Africa/Lagos', new Date());
    const query = {
      locationId: 'loc-lekki',
      startDate: addDays(today, -13),
      endDate: addDays(today, -1),
    };
    const { totals, byDay, topMovies } = await api.reports.summary(query);
    const first = await api.reports.showtimes(query, 1);
    expect(byDay).toHaveLength(13);
    expect(first.data).toHaveLength(20);
    expect(first.meta).toMatchObject({ total: 13 * 11, hasNextPage: true });
    expect(totals.netRevenue).toBe(totals.revenue - totals.refunds);
    expect(totals.refunds).toBeGreaterThan(0);
    for (const parts of [byDay, topMovies]) {
      expect(parts.reduce((sum, part) => sum + part.netRevenue, 0)).toBe(
        totals.netRevenue,
      );
    }

    // A refund moves money from kept to refunded, and what was paid stays.
    const { showtimeId } = first.data[3];
    const { data: booked } = await api.reservations.list(
      'live',
      { showtimeId, status: 'confirmed' },
      1,
    );
    const { total, concessions } = await api.reservations.get(
      'live',
      booked[0].id,
    );
    const tickets = total - (concessions?.total ?? 0);
    await api.reservations.refund('live', booked[0].id);
    const after = await api.reports.summary(query);
    expect(after.totals).toMatchObject({
      revenue: totals.revenue,
      netRevenue: totals.netRevenue - tickets,
    });

    const csv = await (await api.reports.export(query)).text();
    expect(csv.split('\n')).toHaveLength(13 * 11 + 3);

    await onPlan('none');
    await expect(
      api.reports.summary({ ...query, startDate: addDays(today, -91) }),
    ).rejects.toMatchObject({
      code: 'report_history_limited',
      details: { days: 90, earliest: addDays(today, -90) },
    });
    await signIn('staff');
    await expect(api.reports.summary(query)).rejects.toMatchObject({
      code: 'insufficient_role',
    });
  });
});
