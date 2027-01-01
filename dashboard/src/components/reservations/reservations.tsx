'use client';

import { Search, X } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { IconButton } from '@/components/shared/icon-button';
import { Link } from '@/components/shared/link';
import { LoadError } from '@/components/shared/load-error';
import { LoadingButton } from '@/components/shared/loading-button';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { Skeleton } from '@/components/ui/skeleton';
import { useLocations } from '@/hooks/use-locations';
import { useReservations } from '@/hooks/use-reservations';
import { useShowtime } from '@/hooks/use-showtimes';
import { formatMoney } from '@/lib/money';
import { parseSearch, STATUS_LABELS } from '@/lib/reservations';
import { formatMoment } from '@/lib/schedule';
import { useModeStore } from '@/lib/store';
import type {
  Location,
  ReservationStatus,
  ReservationSummary,
} from '@/lib/types';
import { cn } from '@/lib/utils';
import { Status } from './status';

const SEARCH_DELAY_MS = 350;

/** A slim ticket. The end with the code comes loose when you reach for it, and stays off once it's no longer good. */
function ReservationRow({
  reservation: {
    id,
    code,
    status,
    customerName,
    customerEmail,
    movieTitle,
    showtime,
    total,
    currency,
    createdAt,
  },
  location,
  showLocation,
}: {
  reservation: ReservationSummary;
  location?: Location;
  showLocation: boolean;
}) {
  const isOver = status !== 'confirmed' && status !== 'pending';
  const at = (moment: string) =>
    location ? formatMoment(location.timezone, moment) : '';

  return (
    <li>
      <Link
        href={`/reservations/${id}`}
        className="group flex rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <span
          className={cn(
            'stub tear-right flex w-28 shrink-0 items-center justify-center rounded-l-lg bg-card font-semibold tracking-wide sm:w-36 sm:text-lg',
            isOver && '-translate-x-1 -rotate-1 opacity-60',
          )}
        >
          {code}
        </span>
        <span
          className={cn(
            'tear-left grid min-w-0 flex-1 items-center gap-x-5 gap-y-1 rounded-r-lg border-l-2 border-dashed border-background bg-card px-4 py-3.5 transition-colors group-hover:bg-popover sm:px-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_9.5rem_9rem]',
            isOver && 'text-muted-foreground',
          )}
        >
          <span className="min-w-0">
            <span className="block truncate font-semibold">
              {customerName ?? 'Counter sale'}
            </span>
            {customerEmail && (
              <span className="block truncate text-sm text-muted-foreground max-lg:hidden">
                {customerEmail}
              </span>
            )}
          </span>
          <span className="min-w-0">
            <span className="block truncate">{movieTitle}</span>
            <span className="block text-sm text-muted-foreground">
              {at(showtime.startsAt)}
              {showLocation && location && `, ${location.name}`}
            </span>
          </span>
          <span className="flex flex-wrap items-center justify-between gap-x-4 lg:contents">
            <Status status={status} />
            <span className="lg:text-right">
              <span className="font-semibold tabular-nums">
                {formatMoney(total, currency)}
              </span>
              <span className="block text-sm text-muted-foreground max-lg:hidden">
                Booked {at(createdAt).replace(/^\S+ /, '')}
              </span>
            </span>
          </span>
        </span>
      </Link>
    </li>
  );
}

function ShowtimeFilter({
  id,
  locations,
  onClear,
}: {
  id: string;
  locations: Location[];
  onClear: () => void;
}) {
  const { data: showtime } = useShowtime(id);
  const location = locations.find((item) => item.id === showtime?.locationId);

  return (
    <p className="flex w-fit items-center gap-2 rounded-lg bg-secondary py-1 pr-1 pl-3.5">
      <span>
        {showtime && location
          ? `${showtime.movie.title}, ${formatMoment(location.timezone, showtime.startsAt)}`
          : 'One showtime'}
      </span>
      <IconButton
        variant="ghost"
        size="icon-sm"
        label="Show every showtime"
        onClick={onClear}
      >
        <X />
      </IconButton>
    </p>
  );
}

export function Reservations() {
  const params = useSearchParams();
  const mode = useModeStore((state) => state.mode);
  const active = useLocations(false);
  const archived = useLocations(true);
  const locations = [...(active.data ?? []), ...(archived.data ?? [])];

  const search = params.get('q') ?? '';
  const status = params.get('status') as ReservationStatus | null;
  const showtimeId = params.get('showtime');
  const [text, setText] = useState(search);

  // Kept in the address, so opening one and coming back finds the same list.
  const show = (name: string, value: string) => {
    const next = new URLSearchParams(window.location.search);
    if (value) next.set(name, value);
    else next.delete(name);
    window.history.replaceState(null, '', `?${next}`);
  };
  useEffect(() => {
    if (text.trim() === search) return;
    const timer = setTimeout(() => show('q', text.trim()), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [text, search]);

  const found = parseSearch(search);
  const isUnclear = search !== '' && !found;
  const list = useReservations(
    {
      ...found,
      ...(status && { status }),
      ...(showtimeId && { showtimeId }),
    },
    !isUnclear,
  );
  const reservations = list.data?.pages.flatMap(({ data }) => data);
  const total = list.data?.pages[0].meta.total ?? 0;
  const isFiltered = Boolean(search || status || showtimeId);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-8">
      <h1 className="unsqueeze type-heading text-4xl sm:text-6xl">
        Reservations
      </h1>
      <div className="grid gap-4">
        <div className="flex flex-wrap gap-3">
          <div className="relative min-w-0 flex-1 basis-72">
            <Search
              aria-hidden
              className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              type="search"
              aria-label="Find a reservation"
              placeholder="Code, email or phone number"
              autoComplete="off"
              spellCheck={false}
              value={text}
              onChange={(event) => setText(event.target.value)}
              className="pl-11"
            />
          </div>
          <NativeSelect
            aria-label="Status"
            value={status ?? ''}
            onChange={(event) => show('status', event.target.value)}
          >
            <option value="">Any status</option>
            {Object.entries(STATUS_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </NativeSelect>
        </div>
        {showtimeId && (
          <ShowtimeFilter
            id={showtimeId}
            locations={locations}
            onClear={() => show('showtime', '')}
          />
        )}
      </div>

      {isUnclear ? (
        <p className="max-w-[56ch] text-lg text-muted-foreground">
          Type the whole code, email address or phone number. A code is eight
          letters and numbers, printed on the ticket.
        </p>
      ) : reservations?.length ? (
        <section
          aria-busy={list.isPlaceholderData}
          className={cn(
            'grid gap-5 transition-opacity',
            list.isPlaceholderData && 'opacity-50',
          )}
        >
          <p role="status" className="text-muted-foreground tabular-nums">
            {total.toLocaleString('en')}{' '}
            {total === 1 ? 'reservation' : 'reservations'}, newest first
          </p>
          <ul className="grid gap-2.5">
            {reservations.map((reservation) => (
              <ReservationRow
                key={reservation.id}
                reservation={reservation}
                location={locations.find(
                  ({ id }) => id === reservation.showtime.locationId,
                )}
                showLocation={(active.data?.length ?? 0) > 1}
              />
            ))}
          </ul>
          {list.hasNextPage && (
            <LoadingButton
              variant="outline"
              className="justify-self-center"
              loading={list.isFetchingNextPage}
              onClick={() => void list.fetchNextPage()}
            >
              Show more
            </LoadingButton>
          )}
        </section>
      ) : reservations ? (
        <p role="status" className="max-w-[56ch] text-lg text-muted-foreground">
          {found?.code
            ? 'No reservations match. Snacks sold without a ticket are at the box office, under “Snacks only”.'
            : isFiltered
              ? 'No reservations match.'
              : `No reservations in ${mode} mode yet. They appear here as soon as someone books.`}
        </p>
      ) : list.error ? (
        <LoadError
          what="The reservations"
          error={list.error}
          onRetry={() => void list.refetch()}
        />
      ) : (
        <div aria-busy className="grid gap-2.5">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-19" />
          ))}
        </div>
      )}
    </div>
  );
}
