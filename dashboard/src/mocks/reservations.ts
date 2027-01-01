import { hash } from '@/lib/movies';
import type {
  Mode,
  Refund,
  Reservation,
  ReservedConcessions,
  SaleInput,
  SeatLayout,
  ShowtimeSeat,
} from '@/lib/types';
import { sampleSnacks } from './concessions';
import type { MockData } from './data';
import { type MockShowtime, seatKey } from './showtimes';

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;
const HOLD_MS = 10 * MINUTE_MS;
/** Parties sit together, so runs of up to this many seats are booked or free as one. */
const PARTY = 3;
/** The API's alphabet: nothing that is easily misread. */
const LETTERS = '23456789ABCDEFGHJKMNPQRSTVWXYZ';

const FIRST_NAMES = [
  'Amara',
  'Kwame',
  'Zainab',
  'Chidi',
  'Folake',
  'Ibrahim',
  'Ngozi',
  'Sade',
  'Emeka',
  'Halima',
  'Tobi',
  'Yetunde',
  'Uche',
  'Bisi',
  'Musa',
  'Ifeoma',
  'Dayo',
  'Aisha',
];
const LAST_NAMES = [
  'Okafor',
  'Balogun',
  'Danjuma',
  'Eze',
  'Adeyemi',
  'Sanni',
  'Nwosu',
  'Lawal',
  'Akande',
  'Obi',
  'Yusuf',
  'Coker',
  'Ibe',
];

/** What someone changed in the demo, kept apart from the sample reservations. */
export type ReservationChange = Pick<
  Reservation,
  'status' | 'refundedAt' | 'refund'
>;

/** Two seeds, so that thousands of tickets don't end up sharing a code. */
export const codeFor = (text: string, length: number): string => {
  const seeds = [hash(text), hash(`code ${text}`)];
  let code = '';
  for (let index = 0; index < length; index += 1) {
    const turn = index % 2;
    seeds[turn] = (Math.imul(seeds[turn], 0x5bd1e995) + 0x6d2b79f5) >>> 0;
    code += LETTERS[(seeds[turn] >>> 12) % LETTERS.length];
  }
  return code;
};

export const layoutFor = (
  { layouts, oldLayouts }: MockData,
  { layoutId }: MockShowtime,
): SeatLayout =>
  [...Object.values(layouts), ...oldLayouts].find(({ id }) => id === layoutId)!;

const currencyOf = (
  { organizations }: MockData,
  { organizationId }: MockShowtime,
) => organizations.find(({ id }) => id === organizationId)!.currency;

const iso = (at: number) => new Date(at).toISOString();

export const refundOf = (
  reservation: Pick<Reservation, 'id' | 'total' | 'currency'>,
  status: Refund['status'],
  reason: Refund['reason'],
  at: string,
): Refund => ({
  id: `refund-${reservation.id}`,
  status,
  reason,
  amount: reservation.total,
  currency: reservation.currency,
  createdAt: at,
  updatedAt: at,
});

export const refunded = (
  reservation: Reservation,
  reason: Refund['reason'],
  at: string,
): ReservationChange => ({
  status: 'refunded',
  refundedAt: at,
  // Money handed back at the counter is done at once; a card takes days.
  refund: refundOf(
    reservation,
    reservation.channel === 'box_office' ? 'processed' : 'pending',
    reason,
    at,
  ),
});

const ticketFor = (
  mode: Mode,
  reservationId: string,
  seat: ShowtimeSeat,
): Reservation['tickets'][number] => {
  const id = `ticket-${reservationId}-${seat.id}`;
  return {
    id,
    code: codeFor(id, 10),
    // Shaped like the API's, but signed by nobody.
    qrToken: `tk1.${mode}.${codeFor(`qr ${id}`, 22)}.demo`,
    checkedInAt: null,
    showtimeSeatId: seat.id,
    seat: { rowLabel: seat.rowLabel, number: seat.number, type: seat.type },
  };
};

/** Null when there are none. */
const orderOf = (
  reservationId: string,
  items: ReservedConcessions['items'],
): ReservedConcessions | null =>
  items.length
    ? {
        id: `order-${reservationId}`,
        items,
        total: items.reduce(
          (sum, { price, quantity }) => sum + price * quantity,
          0,
        ),
        collectedAt: null,
      }
    : null;

export const soldAtCounter = (
  data: MockData,
  showtime: MockShowtime,
  { customer }: SaleInput,
  seats: ShowtimeSeat[],
  items: ReservedConcessions['items'],
): Reservation => {
  const id = `${showtime.id}~sale-${data.sales.length + 1}`;
  const at = iso(Date.now());
  const concessions = orderOf(id, items);
  return {
    id,
    code: codeFor(`${id} ${at}`, 8),
    showtimeId: showtime.id,
    livemode: showtime.mode === 'live',
    status: 'confirmed',
    channel: 'box_office',
    customerName: customer?.name ?? null,
    customerEmail: customer?.email ?? null,
    customerPhone: customer?.phone ?? null,
    total: seats.reduce(
      (sum, { price }) => sum + price,
      concessions?.total ?? 0,
    ),
    currency: currencyOf(data, showtime),
    createdAt: at,
    expiresAt: null,
    confirmedAt: at,
    cancelledAt: null,
    expiredAt: null,
    refundedAt: null,
    seats,
    tickets: seats.map((seat) => ticketFor(showtime.mode, id, seat)),
    concessions,
    refund: null,
  };
};

/** One party's reservation, made up from its id so it is the same every time. */
const sampleReservation = (
  data: MockData,
  showtime: MockShowtime,
  id: string,
  seats: ShowtimeSeat[],
): Reservation => {
  const pick = hash(id);
  const now = Date.now();
  const starts = Date.parse(showtime.startsAt);
  const bookedBy = Math.min(starts, Date.parse(showtime.booked!.at));
  const chance = hash(`chance ${id}`) % 100;

  const isBoxOffice = pick % 10 < 3;
  const isHold = chance >= 95 && !isBoxOffice;
  const isRecentHold = isHold && pick % 12 === 0;
  const createdAt =
    bookedBy -
    (isRecentHold
      ? (pick % 9) * MINUTE_MS
      : isBoxOffice
        ? 5 * MINUTE_MS + (pick % 90) * MINUTE_MS
        : pick % (2 * DAY_MS));
  const isPending = isHold && createdAt + HOLD_MS > now;
  const isRefunded = chance < 5;
  const isConfirmed = !isHold && !isRefunded;

  const first = FIRST_NAMES[pick % FIRST_NAMES.length];
  const last = LAST_NAMES[hash(`last ${id}`) % LAST_NAMES.length];
  const isAnonymous = isBoxOffice && chance % 2 === 0;
  const currency = currencyOf(data, showtime);
  const concessions = orderOf(id, sampleSnacks(showtime, id, seats.length));
  const total = seats.reduce(
    (sum, { price }) => sum + price,
    concessions?.total ?? 0,
  );
  // Most people stop at the counter on their way in.
  const hasCollected = isConfirmed && starts < now && pick % 12 > 0;
  const refundedAt = iso(Math.min(now, createdAt + 90 * MINUTE_MS));

  return {
    id,
    code: codeFor(id, 8),
    showtimeId: showtime.id,
    livemode: showtime.mode === 'live',
    status: isPending
      ? 'pending'
      : isHold
        ? 'expired'
        : isRefunded
          ? 'refunded'
          : 'confirmed',
    channel: isBoxOffice ? 'box_office' : 'api',
    customerName: isAnonymous ? null : `${first} ${last}`,
    customerEmail: isAnonymous
      ? null
      : `${first}.${last}${pick % 90}@mail.example`.toLowerCase(),
    customerPhone:
      isAnonymous || pick % 4 === 0
        ? null
        : `0800555${String(pick % 10_000).padStart(4, '0')}`,
    total,
    currency,
    createdAt: iso(createdAt),
    expiresAt: isHold ? iso(createdAt + HOLD_MS) : null,
    confirmedAt: isHold ? null : iso(createdAt + (isBoxOffice ? 0 : 90_000)),
    cancelledAt: null,
    expiredAt: isHold && !isPending ? iso(createdAt + HOLD_MS) : null,
    refundedAt: isRefunded ? refundedAt : null,
    seats: isConfirmed || isPending ? seats : [],
    tickets: isHold
      ? []
      : seats.map((seat) => {
          const ticket = ticketFor(showtime.mode, id, seat);
          const hasArrived =
            isConfirmed && starts < now && hash(ticket.id) % 12 > 0;
          return hasArrived
            ? { ...ticket, checkedInAt: iso(starts - (pick % 25) * MINUTE_MS) }
            : ticket;
        }),
    concessions: concessions && {
      ...concessions,
      collectedAt: hasCollected ? iso(starts - (pick % 20) * MINUTE_MS) : null,
    },
    refund: isRefunded
      ? refundOf(
          { id, total, currency },
          isBoxOffice || chance > 1
            ? 'processed'
            : chance
              ? 'processing'
              : 'failed',
          'requested',
          refundedAt,
        )
      : null,
  };
};

/** A cancelled showing refunds online sales. Counter sales wait for staff to hand the money back. */
const afterCancelling = (
  reservation: Reservation,
  { cancelledAt }: MockShowtime,
): Reservation => {
  if (!cancelledAt) return reservation;
  if (reservation.status === 'pending') {
    return { ...reservation, status: 'cancelled', cancelledAt, seats: [] };
  }
  return reservation.status === 'confirmed' && reservation.channel === 'api'
    ? {
        ...reservation,
        ...refunded(reservation, 'showtime_cancelled', cancelledAt),
        seats: [],
      }
    : reservation;
};

const sampleReservations = (
  data: MockData,
  showtime: MockShowtime,
): Reservation[] => {
  if (!showtime.booked) return [];
  const { share } = showtime.booked;
  const parties = new Map<string, ShowtimeSeat[]>();
  for (const seat of layoutFor(data, showtime).seats) {
    const party = `${seat.gridRow}-${Math.floor(seat.gridColumn / PARTY)}`;
    if (hash(`${showtime.id}/${party}`) % 100 >= share * 100) continue;
    const id = `${showtime.id}~${party}`;
    parties.set(id, [
      ...(parties.get(id) ?? []),
      {
        ...seat,
        id: seatKey(seat),
        price: showtime.prices[seat.type] ?? 0,
      },
    ]);
  }

  return [...parties].map(([id, seats]) =>
    sampleReservation(data, showtime, id, seats),
  );
};

/** Everyone who booked a showing. */
export const reservationsFor = (
  data: MockData,
  showtime: MockShowtime,
): Reservation[] =>
  [
    ...sampleReservations(data, showtime),
    ...data.sales.filter(({ showtimeId }) => showtimeId === showtime.id),
  ].map((item) => {
    const change = data.reservationChanges[item.id];
    const reservation = afterCancelling(
      {
        ...item,
        tickets: item.tickets.map((ticket) => ({
          ...ticket,
          checkedInAt: data.checkIns[ticket.id] ?? ticket.checkedInAt,
        })),
        concessions: item.concessions && {
          ...item.concessions,
          collectedAt:
            data.collections[item.id] ?? item.concessions.collectedAt,
        },
      },
      showtime,
    );
    return change ? { ...reservation, ...change, seats: [] } : reservation;
  });

/** Seats nobody else can book, as "row:column". */
export const takenSeats = (data: MockData, showtime: MockShowtime) => {
  const seats = (status: Reservation['status']) =>
    reservationsFor(data, showtime)
      .filter((item) => item.status === status)
      .flatMap((item) => item.seats.map(({ id }) => id));
  return { sold: seats('confirmed'), held: seats('pending') };
};
