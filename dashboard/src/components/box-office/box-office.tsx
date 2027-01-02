'use client';

import { Popcorn } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { Poster } from '@/components/movies/poster';
import { Link } from '@/components/shared/link';
import { LoadError } from '@/components/shared/load-error';
import { LocationSelect } from '@/components/shared/location-select';
import { TextLink } from '@/components/shared/text-link';
import { buttonVariants } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useLocations } from '@/hooks/use-locations';
import { useNow } from '@/hooks/use-now';
import { useSession } from '@/hooks/use-session';
import { useShowtimes } from '@/hooks/use-showtimes';
import { canManage } from '@/lib/access';
import { formatRuntime } from '@/lib/movies';
import { addDays, formatDate, localDate } from '@/lib/schedule';
import { useCounterStore } from '@/lib/store';
import { timeIn } from '@/lib/time-zones';
import type { Location, ShowtimeView } from '@/lib/types';
import { cn } from '@/lib/utils';
import { LiveSalesNotice } from './live-sales-notice';
import { SellSeats } from './sell-seats';
import { SellSnacks } from './sell-snacks';

const REFRESH_MS = 30_000;
const DAYS_ON_OFFER = 7;
const MINUTE_MS = 60_000;
/** Close enough to the start to say how long is left. */
const SOON_MINUTES = 60;
const NEARLY_FULL = 10;

const startsIn = (startsAt: string, now: number): string | null => {
  const minutes = Math.round((Date.parse(startsAt) - now) / MINUTE_MS);
  if (minutes > SOON_MINUTES) return null;
  if (minutes > 0) return `Starts in ${minutes} min`;
  return minutes === 0 ? 'Starting now' : `Started ${-minutes} min ago`;
};

/** A showing as a ticket: the time tears off, and the bar shows how full it is. */
function Showing({
  showtime: { id, startsAt, screen, seats },
  timeZone,
  now,
}: {
  showtime: ShowtimeView;
  timeZone: string;
  now: number;
}) {
  const { available, held, sold } = seats;
  const capacity = available + held + sold;
  const soon = startsIn(startsAt, now);
  const isFull = available === 0;

  const content = (
    <>
      <span
        className={cn(
          'stub type-heading tear-right grid w-24 shrink-0 place-items-center rounded-l-lg bg-card text-2xl tabular-nums',
          isFull && 'opacity-60',
        )}
      >
        {timeIn(timeZone, new Date(startsAt))}
      </span>
      <span
        className={cn(
          'tear-left grid min-w-0 flex-1 gap-1.5 rounded-r-lg border-l-2 border-dashed border-background bg-card px-4 py-3 transition-colors',
          isFull ? 'text-muted-foreground' : 'group-hover:bg-popover',
        )}
      >
        <span className="flex items-baseline justify-between gap-3">
          <span className="truncate font-semibold">{screen.name}</span>
          <span
            className={cn(
              'shrink-0 text-sm tabular-nums',
              available <= NEARLY_FULL && !isFull
                ? 'font-semibold text-destructive'
                : 'text-muted-foreground',
            )}
          >
            {isFull ? 'Sold out' : `${available} left`}
          </span>
        </span>
        <span
          aria-hidden
          className="h-1 overflow-hidden rounded-full bg-secondary"
        >
          <span
            className="block h-full rounded-full bg-(--seat)"
            style={{ width: `${((sold + held) / capacity) * 100}%` }}
          />
        </span>
        <span className="text-sm text-muted-foreground">
          {soon ?? screen.format ?? 'On sale'}
        </span>
      </span>
    </>
  );

  return (
    <li>
      {isFull ? (
        <span className="flex">{content}</span>
      ) : (
        <Link
          href={`/box-office?showtime=${id}`}
          className="group flex rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          {content}
        </Link>
      )}
    </li>
  );
}

function Board({
  location,
  date,
  now,
  canEdit,
}: {
  location: Location;
  date: string;
  now: number;
  canEdit: boolean;
}) {
  const day = useShowtimes(location.id, date, REFRESH_MS);

  if (!day.data) {
    return day.error ? (
      <LoadError
        what="The showings"
        error={day.error}
        onRetry={() => void day.refetch()}
      />
    ) : (
      <Skeleton aria-busy className="h-80" />
    );
  }

  const onSale = day.data
    .filter(
      ({ status, endsAt }) =>
        status === 'published' && Date.parse(endsAt) > now,
    )
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  // Movies come in the order they next start.
  const movies = new Map<string, ShowtimeView[]>();
  for (const showtime of onSale) {
    const { id } = showtime.movie;
    movies.set(id, [...(movies.get(id) ?? []), showtime]);
  }

  if (!onSale.length) {
    return (
      <div className="grid justify-items-start gap-3">
        <p className="text-lg text-muted-foreground">
          Nothing is on sale at {location.name} on{' '}
          {formatDate(date, { weekday: 'long' })}.
        </p>
        {canEdit && (
          <TextLink
            href={`/showtimes?${new URLSearchParams({ location: location.id, date })}`}
          >
            Open the schedule
          </TextLink>
        )}
      </div>
    );
  }
  return (
    <ul className="grid gap-10">
      {[...movies.values()].map((showings) => {
        const [{ movie }] = showings;
        return (
          <li key={movie.id} className="flex gap-4 sm:gap-7">
            <Poster
              title={movie.title}
              url={movie.posterUrl}
              className="w-16 shrink-0 self-start sm:w-32"
            />
            <div className="grid min-w-0 flex-1 content-start gap-4">
              <div>
                <h2 className="type-heading text-2xl wrap-anywhere sm:text-3xl">
                  {movie.title}
                </h2>
                <p className="mt-1 text-muted-foreground">
                  {formatRuntime(movie.runtimeMinutes)}
                  {movie.rating && `, rated ${movie.rating}`}
                </p>
              </div>
              <ul className="grid gap-3 sm:grid-cols-[repeat(auto-fill,minmax(17rem,1fr))]">
                {showings.map((showtime) => (
                  <Showing
                    key={showtime.id}
                    showtime={showtime}
                    timeZone={location.timezone}
                    now={now}
                  />
                ))}
              </ul>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function Counter() {
  const params = useSearchParams();
  const now = useNow();
  const { data: session } = useSession();
  const { data: locations, error, refetch } = useLocations(false);
  const { locationId, setLocationId } = useCounterStore();
  if (!session?.organization) return null;

  const { organization } = session;
  const canEdit = canManage(organization);
  const find = (id: string | null) =>
    locations?.find((location) => location.id === id);
  const location =
    find(params.get('location')) ?? find(locationId) ?? locations?.[0];
  const today = location && localDate(location.timezone, new Date(now));
  const asked = params.get('date');
  const date = today && asked && asked > today ? asked : today;

  const show = (changes: Record<string, string>) => {
    const next = new URLSearchParams({
      location: location!.id,
      date: date!,
      ...changes,
    });
    window.history.replaceState(null, '', `?${next}`);
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="unsqueeze type-heading text-4xl sm:text-6xl">
          Box office
        </h1>
        <div className="flex flex-wrap gap-3">
          {location && (
            <Link
              href={`/box-office?${new URLSearchParams({ snacks: '', location: location.id })}`}
              className={cn(buttonVariants({ variant: 'outline' }))}
            >
              <Popcorn />
              Snacks only
            </Link>
          )}
          {location && locations!.length > 1 && (
            <LocationSelect
              locations={locations!}
              value={location.id}
              onChange={(id) => {
                setLocationId(id);
                show({ location: id });
              }}
            />
          )}
        </div>
      </header>
      <LiveSalesNotice />
      {location && date ? (
        <>
          <div
            role="group"
            aria-label="Day"
            className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0"
          >
            {Array.from({ length: DAYS_ON_OFFER }, (_, index) => {
              const day = addDays(today!, index);
              return (
                <button
                  key={day}
                  type="button"
                  aria-pressed={day === date}
                  onClick={() => show({ date: day })}
                  className="h-10 shrink-0 cursor-pointer rounded-lg px-4 font-semibold outline-none hover:bg-secondary focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset aria-pressed:bg-primary aria-pressed:text-primary-foreground"
                >
                  {index === 0
                    ? 'Today'
                    : index === 1
                      ? 'Tomorrow'
                      : formatDate(day, { weekday: 'short', day: 'numeric' })}
                </button>
              );
            })}
          </div>
          <Board
            key={`${location.id} ${date}`}
            location={location}
            date={date}
            now={now}
            canEdit={canEdit}
          />
        </>
      ) : locations ? (
        <p className="text-lg text-muted-foreground">
          There are no locations to sell at yet.
        </p>
      ) : error ? (
        <LoadError
          what="Your locations"
          error={error}
          onRetry={() => void refetch()}
        />
      ) : (
        <Skeleton aria-busy className="h-80" />
      )}
    </div>
  );
}

export function BoxOffice() {
  const params = useSearchParams();
  const showtimeId = params.get('showtime');
  if (params.has('snacks')) return <SellSnacks />;
  return showtimeId ? (
    <SellSeats key={showtimeId} showtimeId={showtimeId} />
  ) : (
    <Counter />
  );
}
