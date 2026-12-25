import { localDate, MINUTE_MS, upcomingDates } from '@/lib/time';
import type {
  Reservation,
  ReservationInput,
  SeatMap,
  SeatType,
  Showtime,
} from '@/lib/types';
import {
  LAYOUT,
  LOCATIONS,
  MOVIES,
  PRICES,
  SCREENS,
  START_TIMES,
} from './data';

const STORAGE_KEY = 'lagoon-bookings';
const HOLD_MS = 10 * MINUTE_MS;
/** Long enough to see the ticket being made. */
const PAYMENT_MS = 2500;
const CURRENCY = 'NGN';
const SEAT_TYPES: Record<string, SeatType> = {
  S: 'standard',
  V: 'vip',
  C: 'couple',
  W: 'wheelchair',
};

interface MockReservation extends Reservation {
  paidAt: string | null;
}

class MockError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(code);
  }
}

/** The same number for the same text every time, so the programme stays put between visits. */
const hash = (text: string): number => {
  let value = 2166136261;
  for (const letter of text) {
    value = Math.imul(value ^ letter.charCodeAt(0), 16777619);
  }
  value = Math.imul(value ^ (value >>> 15), 2246822507);
  value = Math.imul(value ^ (value >>> 13), 3266489909);
  return (value ^ (value >>> 16)) >>> 0;
};

/** Kept here too, for browsers that refuse storage. */
let memory: MockReservation[] = [];

const readAll = (): MockReservation[] => {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
  } catch {
    return memory;
  }
};

const writeAll = (reservations: MockReservation[]) => {
  memory = reservations;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(reservations));
  } catch {}
};

/** Moves a reservation on to what time has made of it. */
const settle = (reservation: MockReservation): MockReservation => {
  if (reservation.status !== 'pending') return reservation;
  const now = Date.now();
  if (
    reservation.paidAt &&
    Date.parse(reservation.paidAt) + PAYMENT_MS <= now
  ) {
    return {
      ...reservation,
      status: 'confirmed',
      tickets: reservation.seats.map(({ id, rowLabel, number, type }) => {
        const code = hash(`${reservation.id}${id}`)
          .toString(36)
          .toUpperCase()
          .replace(/[01ILOU]/g, 'X')
          .padStart(8, 'K')
          .slice(0, 8);
        return {
          id: `${reservation.id}-${id}`,
          code,
          qrToken: `sample.${code}`,
          seat: { rowLabel, number, type },
        };
      }),
    };
  }
  return !reservation.paidAt && Date.parse(reservation.expiresAt!) <= now
    ? { ...reservation, status: 'expired', seats: [] }
    : reservation;
};

const reservations = () => readAll().map(settle);

const update = (
  id: string,
  change: (reservation: MockReservation) => MockReservation,
): MockReservation => {
  const all = reservations();
  const index = all.findIndex((reservation) => reservation.id === id);
  if (index < 0) throw new MockError(404, 'not_found');
  all[index] = change(all[index]);
  writeAll(all);
  return all[index];
};

const showtimeId = (location: string, movie: string, date: string, i: number) =>
  `${location}_${movie}_${date}_${i}`;

const buildShowtime = (id: string): Showtime => {
  const [locationId, movieId, date, index] = id.split('_');
  const movie = MOVIES.find((item) => item.id === movieId);
  const time = START_TIMES[Number(index)];
  if (!movie || !time || !LOCATIONS.some((item) => item.id === locationId)) {
    throw new MockError(404, 'not_found');
  }
  const { title, runtimeMinutes, rating, posterUrl, posterFocus } = movie;
  const showtime: Showtime = {
    id,
    locationId,
    startsAt: new Date(`${date}T${time}:00+01:00`).toISOString(),
    prices: PRICES,
    currency: CURRENCY,
    movie: {
      id: movieId,
      title,
      runtimeMinutes,
      rating,
      posterUrl,
      posterFocus,
    },
    screen: SCREENS[hash(`${movieId}${date}`) % SCREENS.length],
    seats: { available: 0, held: 0, sold: 0 },
  };
  const { seats } = buildSeats(showtime);
  const available = seats.filter((seat) => seat.available).length;
  return {
    ...showtime,
    seats: { available, held: 0, sold: seats.length - available },
  };
};

const buildSeats = ({ id }: Pick<Showtime, 'id'>): SeatMap => {
  const taken = new Set(
    reservations().flatMap((reservation) =>
      reservation.showtimeId === id
        ? reservation.seats.map((seat) => seat.id)
        : [],
    ),
  );
  // A few showings are nearly full, and one in thirteen has sold out.
  const mood = hash(id) % 13;
  const sold = mood === 0 ? 100 : mood < 4 ? 82 : 24;
  return {
    showtimeId: id,
    rows: LAYOUT.length,
    columns: LAYOUT[0].length,
    currency: CURRENCY,
    seats: LAYOUT.flatMap((row, gridRow) => {
      let number = 0;
      return [...row].flatMap((letter, gridColumn) => {
        const type = SEAT_TYPES[letter];
        if (!type) return [];
        number += 1;
        const seatId = `${id}_${gridRow}-${gridColumn}`;
        return [
          {
            id: seatId,
            gridRow,
            gridColumn,
            rowLabel: String.fromCharCode(65 + gridRow),
            number,
            type,
            price: PRICES[type],
            available: !taken.has(seatId) && hash(seatId) % 100 >= sold,
          },
        ];
      });
    }),
  };
};

const programme = (locationId: string, date: string): Showtime[] =>
  MOVIES.flatMap(({ id }) => {
    const pattern = hash(`${locationId}${id}${date}`);
    return START_TIMES.flatMap((_, i) =>
      // Everything shows at 7:30, and at some of the other times.
      i === 3 || (pattern >> i) & 1
        ? [buildShowtime(showtimeId(locationId, id, date, i))]
        : [],
    );
  });

const reserve = ({
  showtimeId: id,
  seatIds,
  customer,
}: ReservationInput): MockReservation => {
  const showtime = buildShowtime(id);
  if (Date.parse(showtime.startsAt) <= Date.now()) {
    throw new MockError(409, 'showtime_not_bookable');
  }
  const seats = buildSeats(showtime).seats.filter(
    (seat) => seatIds.includes(seat.id) && seat.available,
  );
  if (seats.length !== seatIds.length) {
    throw new MockError(409, 'seats_unavailable');
  }
  const reservation: MockReservation = {
    id: crypto.randomUUID(),
    showtimeId: id,
    status: 'pending',
    customerName: customer.name,
    customerEmail: customer.email,
    total: seats.reduce((sum, { price }) => sum + price, 0),
    currency: CURRENCY,
    expiresAt: new Date(Date.now() + HOLD_MS).toISOString(),
    seats,
    tickets: [],
    paidAt: null,
  };
  writeAll([...reservations(), reservation]);
  return reservation;
};

const checkout = (id: string) => {
  update(id, (reservation) => {
    if (reservation.status !== 'pending') {
      throw new MockError(409, 'reservation_not_payable');
    }
    return { ...reservation, paidAt: new Date().toISOString() };
  });
  // The sample data skips Paystack and comes straight back, paid.
  return { authorizationUrl: `/bookings/${id}?paid=1` };
};

const answer = (path: string, init: RequestInit): unknown => {
  const url = new URL(path, 'http://mock');
  const [resource, id, action] = url.pathname
    .slice(1)
    .split('/')
    .map(decodeURIComponent);

  if (init.method === 'POST') {
    if (resource !== 'reservations') throw new MockError(404, 'not_found');
    if (!id) return reserve(JSON.parse(String(init.body)));
    if (action === 'checkout') return checkout(id);
    return update(id, (reservation) => {
      if (reservation.status !== 'pending') {
        throw new MockError(409, 'reservation_not_cancellable');
      }
      return { ...reservation, status: 'cancelled', seats: [] };
    });
  }

  if (resource === 'reservations') {
    return update(id, (reservation) => reservation);
  }
  if (resource === 'showtimes') {
    return action ? buildSeats(buildShowtime(id)) : buildShowtime(id);
  }
  if (!id) return LOCATIONS;
  const location = LOCATIONS.find((item) => item.id === id);
  if (!location) throw new MockError(404, 'not_found');
  if (action === 'movies') return MOVIES;
  const date =
    url.searchParams.get('date') ?? localDate(new Date(), location.timezone);
  return upcomingDates(location.timezone).includes(date)
    ? programme(id, date)
    : [];
};

export const handleMockRequest = async (
  path: string,
  init: RequestInit = {},
): Promise<Response> => {
  await new Promise((resolve) => setTimeout(resolve, 150));
  try {
    return Response.json({ data: answer(path, init) });
  } catch (error) {
    if (!(error instanceof MockError)) throw error;
    return Response.json(
      { error: { code: error.code, message: error.code } },
      { status: error.status },
    );
  }
};
