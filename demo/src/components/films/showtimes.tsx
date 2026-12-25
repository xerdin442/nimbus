'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { Skeleton } from '@/components/ui/skeleton';
import { api, errorMessage } from '@/lib/api-client';
import { formatMoney } from '@/lib/money';
import { formatDate, formatTime } from '@/lib/time';
import type { Location, Movie, Showtime } from '@/lib/types';
import { cn } from '@/lib/utils';

/** Below this share of the room, say that seats are running out. */
const FEW_LEFT = 0.25;

const saleNote = ({ prices, currency, seats }: Showtime): string => {
  const total = seats.available + seats.held + seats.sold;
  if (seats.available <= total * FEW_LEFT) return 'Few seats left';
  return `From ${formatMoney(Math.min(...Object.values(prices)), currency)}`;
};

export function Showtimes({
  location,
  movie,
  date,
}: {
  location: Location;
  movie: Movie;
  date: string;
}) {
  const { data, error, dataUpdatedAt } = useQuery({
    queryKey: ['showtimes', location.id, date],
    queryFn: () => api.showtimes(location.id, date),
  });

  if (error) {
    return (
      <p role="alert" className="mt-4">
        {errorMessage(error)}
      </p>
    );
  }
  if (!data) {
    return (
      <div className="mt-4 flex gap-3">
        <Skeleton className="h-18 w-32 rounded-lg" />
        <Skeleton className="h-18 w-32 rounded-lg" />
      </div>
    );
  }

  const showtimes = data
    .filter((showtime) => showtime.movie.id === movie.id)
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  if (!showtimes.length) {
    return (
      <p className="mt-4 flex min-h-18 items-center">
        No showings on {formatDate(date, { weekday: 'long' })}. Try another day.
      </p>
    );
  }

  return (
    <ul
      key={`${movie.id}${date}`}
      aria-label="Showtimes"
      className="mt-4 flex flex-wrap gap-3"
    >
      {showtimes.map((showtime, i) => {
        const time = formatTime(showtime.startsAt, location.timezone);
        const hasStarted = Date.parse(showtime.startsAt) <= dataUpdatedAt;
        const isClosed = hasStarted || !showtime.seats.available;
        const className =
          'block min-h-18 rounded-lg px-4 py-3 text-sm leading-snug whitespace-nowrap sm:px-5';
        const content = (
          <>
            <b className="type-heading block pb-0.5 text-[1.35rem] sm:text-2xl">
              {time}
            </b>
            {hasStarted
              ? 'Started'
              : isClosed
                ? 'Sold out'
                : saleNote(showtime)}
          </>
        );
        return (
          <li
            key={showtime.id}
            className="arrive"
            style={{ '--i': i } as React.CSSProperties}
          >
            {isClosed ? (
              <span
                className={cn(className, 'border-2 border-input opacity-65')}
              >
                {content}
              </span>
            ) : (
              <Link
                href={`/showtimes/${showtime.id}`}
                className={cn(
                  className,
                  'paper transition-transform outline-none hover:-translate-y-0.5 focus-visible:ring-3 focus-visible:ring-primary',
                )}
              >
                {content}
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}
