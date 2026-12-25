import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { DAY_MS, MINUTE_MS, SECOND_MS, upcomingDates } from '@/lib/time';
import type {
  Location,
  Movie,
  Reservation,
  SeatMap,
  Showtime,
} from '@/lib/types';
import { handleMockRequest } from './server';

const call = async <T>(path: string, body?: unknown) => {
  const answer = handleMockRequest(
    path,
    body === undefined ? {} : { method: 'POST', body: JSON.stringify(body) },
  );
  await vi.advanceTimersByTimeAsync(200);
  const res = await answer;
  const { data, error } = await res.json();
  return { status: res.status, data: data as T, code: error?.code };
};

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-27T08:00:00Z') });
});
afterEach(() => {
  vi.useRealTimers();
});

/** A showing with at least two free seats, and those seats. */
const findSeats = async () => {
  const { data: showtimes } = await call<Showtime[]>(
    '/locations/lekki/showtimes?date=2026-12-28',
  );
  const { id } = showtimes.find(({ seats }) => seats.available > 10)!;
  const { data: map } = await call<SeatMap>(`/showtimes/${id}/seats`);
  return {
    showtimeId: id,
    seatIds: map.seats
      .filter(({ available }) => available)
      .slice(0, 2)
      .map((seat) => seat.id),
  };
};
const reserve = async () => {
  const seats = await findSeats();
  return call<Reservation>('/reservations', {
    ...seats,
    customer: { name: 'Tomi Bello', email: 'tomi@example.com' },
  });
};

it('shows every movie every day at every cinema', async () => {
  const { data: locations } = await call<Location[]>('/locations');
  for (const { id, timezone } of locations) {
    const { data: movies } = await call<Movie[]>(`/locations/${id}/movies`);
    for (const date of upcomingDates(timezone)) {
      const { data } = await call<Showtime[]>(
        `/locations/${id}/showtimes?date=${date}`,
      );
      expect(new Set(data.map(({ movie }) => movie.id)).size).toBe(
        movies.length,
      );
    }
  }
});

it('sells seats once, and issues a ticket for each after the payment', async () => {
  const { data: held } = await reserve();
  expect(held).toMatchObject({ status: 'pending', tickets: [] });

  const { data: map } = await call<SeatMap>(
    `/showtimes/${held.showtimeId}/seats`,
  );
  const taken = map.seats.filter(({ id }) =>
    held.seats.some((seat) => seat.id === id),
  );
  expect(taken.map(({ available }) => available)).toEqual([false, false]);
  const again = await call('/reservations', {
    showtimeId: held.showtimeId,
    seatIds: held.seats.map(({ id }) => id),
    customer: { name: 'Ada', email: 'ada@example.com' },
  });
  expect(again).toMatchObject({ status: 409, code: 'seats_unavailable' });

  await call(`/reservations/${held.id}/checkout`, {});
  await vi.advanceTimersByTimeAsync(5 * SECOND_MS);
  const { data: paid } = await call<Reservation>(`/reservations/${held.id}`);
  expect(paid.status).toBe('confirmed');
  expect(paid.tickets.map(({ seat }) => seat.number)).toEqual(
    held.seats.map(({ number }) => number),
  );
  expect(new Set(paid.tickets.map(({ code }) => code)).size).toBe(2);
});

it('lets seats go when nobody pays in time', async () => {
  const { data: held } = await reserve();
  await vi.advanceTimersByTimeAsync(11 * MINUTE_MS);
  const { data } = await call<Reservation>(`/reservations/${held.id}`);
  expect(data).toMatchObject({ status: 'expired', seats: [] });
  const late = await call(`/reservations/${held.id}/checkout`, {});
  expect(late).toMatchObject({ status: 409, code: 'reservation_not_payable' });
});

it('stops selling once a showing has started', async () => {
  const seats = await findSeats();
  await vi.advanceTimersByTimeAsync(3 * DAY_MS);
  const late = await call('/reservations', {
    ...seats,
    customer: { name: 'Tomi', email: 'tomi@example.com' },
  });
  expect(late).toMatchObject({ status: 409, code: 'showtime_not_bookable' });
});

it('says when something does not exist', async () => {
  expect((await call('/showtimes/nope')).status).toBe(404);
  expect((await call('/reservations/nope')).status).toBe(404);
});
