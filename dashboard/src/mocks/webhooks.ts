import { hash } from '@/lib/movies';
import type { WebhookDelivery } from '@/lib/types';
import type { SignedInContext } from './context';
import type { MockEndpoint } from './data';
import { type Occurrence, recentOccurrences } from './occurrences';

const payloadOf = (
  { data, mode }: SignedInContext,
  { event, at, showtime, reservation, ticket }: Occurrence,
) => {
  const { id, code, status, channel, total, currency } = reservation;
  const { customerName, customerEmail } = reservation;
  const movie = data.movies.find((item) => item.id === showtime.movieId)!;
  return {
    event,
    livemode: mode === 'live',
    createdAt: at,
    data: ticket
      ? {
          ticket: { id: ticket.id, code: ticket.code, checkedInAt: at },
          reservation: { code, customerName, customerEmail },
        }
      : {
          reservation: {
            id,
            code,
            status,
            channel,
            total,
            currency,
            customerName,
            customerEmail,
            showtime: { id: showtime.id, startsAt: showtime.startsAt },
            movie: { id: movie.id, title: movie.title },
          },
        },
  };
};

const outcomeOf = (id: string) => {
  const chance = hash(`hook ${id}`) % 100;
  if (chance >= 3) {
    return {
      status: 'success',
      attempts: chance < 6 ? 2 : 1,
      responseCode: 200,
      lastError: null,
    } as const;
  }
  return chance
    ? ({
        status: 'failed',
        attempts: 8,
        responseCode: 500,
        lastError: 'Endpoint returned HTTP 500',
      } as const)
    : ({
        status: 'failed',
        attempts: 8,
        responseCode: null,
        lastError: 'The operation was aborted due to timeout',
      } as const);
};

/** What each endpoint was told while it was switched on, newest first. */
export const deliveriesFor = (
  context: SignedInContext,
  endpoints: MockEndpoint[],
): WebhookDelivery[] =>
  recentOccurrences(context).flatMap((occurrence) =>
    endpoints
      .filter(
        ({ events, createdAt, stoppedAt }) =>
          events.includes(occurrence.event) &&
          occurrence.at >= createdAt &&
          (!stoppedAt || occurrence.at < stoppedAt),
      )
      .map((endpoint) => {
        const { event, at, reservation, ticket } = occurrence;
        const id = `${endpoint.id}~${event}~${ticket?.id ?? reservation.id}`;
        return {
          id,
          endpointId: endpoint.id,
          event,
          ...outcomeOf(id),
          payload: payloadOf(context, occurrence),
          createdAt: at,
        };
      }),
  );
