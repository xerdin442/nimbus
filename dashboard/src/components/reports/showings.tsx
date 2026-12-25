'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { LoadError } from '@/components/shared/load-error';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useReportShowtimes } from '@/hooks/use-reports';
import { formatMoney } from '@/lib/money';
import { formatMoment } from '@/lib/schedule';
import type { Currency, ReportQuery, ReportShowtime } from '@/lib/types';
import { cn } from '@/lib/utils';

const PER_PAGE = 20;
const COLUMNS =
  'md:grid-cols-[8.5rem_minmax(0,1fr)_minmax(5rem,7.5rem)_3.5rem_6.5rem] md:gap-x-4';

function Row({
  showing: {
    showtimeId,
    startsAt,
    movieTitle,
    screenName,
    status,
    occupancyPct,
    ticketsSold,
    netRevenue,
  },
  timeZone,
  currency,
}: {
  showing: ReportShowtime;
  timeZone: string;
  currency: Currency;
}) {
  return (
    <li>
      <Link
        href={`/showtimes/${showtimeId}`}
        className={cn(
          'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-1.5 px-2 py-3 outline-none hover:bg-card focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset',
          COLUMNS,
        )}
      >
        <span className="text-sm text-muted-foreground tabular-nums max-md:col-start-1 max-md:row-start-2">
          {formatMoment(timeZone, startsAt)}
          <span className="md:hidden">, {screenName}</span>
        </span>
        <span className="min-w-0 max-md:row-start-1">
          <span className="block font-semibold wrap-anywhere">
            {movieTitle}
          </span>
          <span className="block truncate text-sm text-muted-foreground max-md:hidden">
            {screenName}
          </span>
        </span>
        {status === 'cancelled' ? (
          <span className="text-sm text-destructive max-md:col-span-2">
            Cancelled
          </span>
        ) : (
          <span className="flex items-center gap-3 text-sm tabular-nums max-md:col-span-2">
            <span
              aria-hidden
              className="h-1.5 flex-1 overflow-hidden rounded-full bg-secondary"
            >
              <span
                className="block h-full rounded-full bg-(--seat)"
                style={{ width: `${occupancyPct}%` }}
              />
            </span>
            <span className="w-14 text-right md:w-9">
              {Math.round(occupancyPct)}%
              <span className="md:sr-only"> full</span>
            </span>
          </span>
        )}
        <span className="text-right text-sm tabular-nums max-md:col-start-2 max-md:row-start-2 max-md:text-muted-foreground md:text-base">
          {ticketsSold}
          <span className="md:sr-only">
            {' '}
            {ticketsSold === 1 ? 'ticket' : 'tickets'}
          </span>
        </span>
        <span className="text-right font-semibold tabular-nums max-md:col-start-2 max-md:row-start-1">
          {formatMoney(netRevenue, currency)}
        </span>
      </Link>
    </li>
  );
}

/** Each showing in the range, a page at a time. */
export function Showings({
  query,
  timeZone,
  currency,
}: {
  query: ReportQuery;
  timeZone: string;
  currency: Currency;
}) {
  const { locationId, startDate, endDate } = query;
  const list = `${locationId} ${startDate} ${endDate}`;
  const [opened, setOpened] = useState({ list, page: 1 });
  // Another list starts at its first page.
  const page = opened.list === list ? opened.page : 1;
  const setPage = (next: number) => setOpened({ list, page: next });
  const { data, error, refetch, isPlaceholderData } = useReportShowtimes(
    query,
    page,
  );

  if (!data) {
    return error ? (
      <LoadError
        what="The showings"
        error={error}
        onRetry={() => void refetch()}
      />
    ) : (
      <Skeleton aria-busy className="h-96" />
    );
  }

  const { data: showings, meta } = data;
  if (!showings.length) {
    return (
      <p className="text-lg text-muted-foreground">Nothing was showing then.</p>
    );
  }
  const first = (meta.page - 1) * PER_PAGE + 1;

  return (
    <div
      aria-busy={isPlaceholderData}
      className={cn('transition-opacity', isPlaceholderData && 'opacity-50')}
    >
      <div
        aria-hidden
        className={cn(
          'hidden gap-x-5 border-b border-input px-2 pb-2 text-sm text-muted-foreground md:grid',
          COLUMNS,
        )}
      >
        <span>Starts</span>
        <span>Movie</span>
        <span>How full</span>
        <span className="text-right">Tickets</span>
        <span className="text-right">Earned</span>
      </div>
      <ul className="divide-y">
        {showings.map((showing) => (
          <Row
            key={showing.showtimeId}
            showing={showing}
            timeZone={timeZone}
            currency={currency}
          />
        ))}
      </ul>
      {meta.total > PER_PAGE && (
        <div className="mt-4 flex items-center justify-between gap-3">
          <p
            role="status"
            className="text-sm text-muted-foreground tabular-nums"
          >
            {first.toLocaleString('en')} to{' '}
            {(first + showings.length - 1).toLocaleString('en')} of{' '}
            {meta.total.toLocaleString('en')}
          </p>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="icon-lg"
              aria-label="Page before"
              disabled={meta.page === 1 || isPlaceholderData}
              onClick={() => setPage(meta.page - 1)}
            >
              <ChevronLeft />
            </Button>
            <Button
              variant="outline"
              size="icon-lg"
              aria-label="Next page"
              disabled={!meta.hasNextPage || isPlaceholderData}
              onClick={() => setPage(meta.page + 1)}
            >
              <ChevronRight />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
