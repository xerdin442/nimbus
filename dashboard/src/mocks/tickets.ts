import { localDate } from '@/lib/schedule';
import { DOORS_BEFORE_MS } from '@/lib/tickets';
import type {
  Mode,
  Reservation,
  ScanInput,
  ScanOutcome,
  ScanResult,
} from '@/lib/types';
import type { MockData, MockUser } from './data';
import { reservationsFor } from './reservations';
import { type MockShowtime, recentShowtimes } from './showtimes';

interface Issued {
  showtime: MockShowtime;
  reservation: Reservation;
  ticket: Reservation['tickets'][number];
}
interface Door {
  mode: Mode;
  locationId: string;
}

const issuedBy = (data: MockData, organizationId: string): Issued[] =>
  recentShowtimes(data)
    .filter((showtime) => showtime.organizationId === organizationId)
    .flatMap((showtime) =>
      reservationsFor(data, showtime).flatMap((reservation) =>
        reservation.tickets.map((ticket) => ({
          showtime,
          reservation,
          ticket,
        })),
      ),
    );

/**
 * The showings a door is letting people into. The demo has to work at any hour, so when none is
 * open the next one opens early.
 */
const openShowings = (data: MockData, { mode, locationId }: Door) => {
  const now = Date.now();
  const coming = data.showtimes
    .filter(
      (item) =>
        item.mode === mode &&
        item.locationId === locationId &&
        item.status === 'published' &&
        Date.parse(item.endsAt) >= now,
    )
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const open = coming.filter(
    ({ startsAt }) => Date.parse(startsAt) - DOORS_BEFORE_MS <= now,
  );
  return new Set((open.length ? open : coming.slice(0, 1)).map(({ id }) => id));
};

const resultOf = (
  data: MockData,
  { showtime, reservation, ticket }: Issued,
  door: Door,
  open: Set<string>,
): ScanResult => {
  if (showtime.mode !== door.mode) return 'wrong_mode';
  if (reservation.status !== 'confirmed' || showtime.status === 'cancelled') {
    return 'void';
  }
  if (showtime.locationId !== door.locationId) return 'wrong_location';
  if (Date.parse(showtime.endsAt) < Date.now()) return 'showtime_ended';
  if (!open.has(showtime.id)) {
    const { timezone } = data.locations.find(
      ({ id }) => id === showtime.locationId,
    )!;
    return localDate(timezone, new Date()) ===
      localDate(timezone, new Date(showtime.startsAt))
      ? 'too_early'
      : 'not_today';
  }
  return ticket.checkedInAt ? 'already_used' : 'valid';
};

export const scanTicket = (
  data: MockData,
  { organizationId }: MockUser,
  mode: Mode,
  { locationId, token, code }: ScanInput,
): ScanOutcome => {
  const issued = issuedBy(data, organizationId).find(({ ticket }) =>
    token ? ticket.qrToken === token : ticket.code === code,
  );
  if (!issued) return { result: 'invalid' };

  const door = { mode, locationId };
  const result = resultOf(data, issued, door, openShowings(data, door));
  if (result === 'wrong_mode') return { result };
  const { showtime, reservation, ticket } = issued;
  if (result === 'valid') data.checkIns[ticket.id] = new Date().toISOString();
  return {
    result,
    ticket: {
      id: ticket.id,
      code: ticket.code,
      seat: ticket.seat,
      reservationCode: reservation.code,
      customerName: reservation.customerName,
      movieTitle: data.movies.find(({ id }) => id === showtime.movieId)!.title,
      screenName: data.screens.find(({ id }) => id === showtime.screenId)!.name,
      startsAt: showtime.startsAt,
      checkedInAt: data.checkIns[ticket.id] ?? ticket.checkedInAt,
    },
  };
};

export interface SampleTicket {
  result: ScanResult;
  qrToken: string;
}

/** One ticket for each answer the scanner can give at a door right now. */
export const sampleTickets = (
  data: MockData,
  { organizationId }: MockUser,
  door: Door,
): SampleTicket[] => {
  const open = openShowings(data, door);
  const samples = new Map<ScanResult, string>();
  for (const issued of issuedBy(data, organizationId)) {
    const result = resultOf(data, issued, door, open);
    if (!samples.has(result)) samples.set(result, issued.ticket.qrToken);
  }
  return [...samples].map(([result, qrToken]) => ({ result, qrToken }));
};
