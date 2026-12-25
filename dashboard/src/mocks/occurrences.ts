import type { Reservation, Ticket, WebhookEvent } from '@/lib/types';
import type { SignedInContext } from './context';
import { reservationsFor } from './reservations';
import { type MockShowtime, recentShowtimes } from './showtimes';

export interface Occurrence {
  event: WebhookEvent;
  at: string;
  showtime: MockShowtime;
  reservation: Reservation;
  ticket?: Ticket;
}

/** Everything that has happened to recent reservations, newest first. */
export const recentOccurrences = ({
  data,
  user,
  mode,
}: SignedInContext): Occurrence[] => {
  const now = new Date().toISOString();
  return recentShowtimes(data)
    .filter(
      (item) =>
        item.organizationId === user.organizationId && item.mode === mode,
    )
    .flatMap((showtime) =>
      reservationsFor(data, showtime).flatMap((reservation) => {
        const moments: [WebhookEvent, string | null, Ticket?][] = [
          // The API doesn't announce counter sales.
          [
            'reservation.confirmed',
            reservation.channel === 'api' ? reservation.confirmedAt : null,
          ],
          ['reservation.cancelled', reservation.cancelledAt],
          ['reservation.expired', reservation.expiredAt],
          ['reservation.refunded', reservation.refundedAt],
          ...reservation.tickets.map(
            (ticket): [WebhookEvent, string | null, Ticket] => [
              'ticket.checked_in',
              ticket.checkedInAt,
              ticket,
            ],
          ),
        ];
        return moments.flatMap(([event, at, ticket]) =>
          at && at <= now ? [{ event, at, showtime, reservation, ticket }] : [],
        );
      }),
    )
    .sort((a, b) => b.at.localeCompare(a.at));
};
