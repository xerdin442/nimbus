'use client';

import { Plus } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { Poster } from '@/components/movies/poster';
import { Link } from '@/components/shared/link';
import { LoadError } from '@/components/shared/load-error';
import { LocationSelect } from '@/components/shared/location-select';
import { TextLink } from '@/components/shared/text-link';
import { buttonVariants } from '@/components/ui/button';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { Skeleton } from '@/components/ui/skeleton';
import { useLocations, useScreens } from '@/hooks/use-locations';
import { useNow } from '@/hooks/use-now';
import { useSession } from '@/hooks/use-session';
import { useShowtimes } from '@/hooks/use-showtimes';
import { canManage } from '@/lib/access';
import { boardFor, localDate } from '@/lib/schedule';
import { timeIn } from '@/lib/time-zones';
import type { CinemaScreen, Location, ShowtimeView } from '@/lib/types';
import { cn } from '@/lib/utils';
import { BoardScroller, Hours, Lane, Playhead } from './lane';
import { Week } from './week';

const newShowtimeHref = (params: Record<string, string>) =>
  `/showtimes/new?${new URLSearchParams(params)}`;

/** Every screen's day side by side, on wide screens. */
function DayBoard({
  location,
  date,
  screens,
  showtimes,
  canAdd,
  now,
}: {
  location: Location;
  date: string;
  screens: CinemaScreen[];
  showtimes: ShowtimeView[];
  canAdd: boolean;
  now: number;
}) {
  const board = boardFor(location.timezone, date, showtimes);
  // Not "now", so the board doesn't move under someone every minute.
  const [openedAt] = useState(now);

  return (
    <BoardScroller key={date} board={board} focus={openedAt}>
      <Hours board={board} timeZone={location.timezone} />
      <div className="relative grid gap-5">
        <Playhead board={board} now={now} />
        {screens.map((screen) => (
          <section key={screen.id} className="grid gap-1.5">
            <div className="sticky left-0 flex h-8 w-fit items-center gap-2">
              <h3 className="font-semibold">{screen.name}</h3>
              <span className="text-sm text-muted-foreground">
                {screen.format}
              </span>
              {canAdd && !screen.archivedAt && (
                <Tooltip>
                  <TooltipTrigger
                    render={
                      <Link
                        href={newShowtimeHref({
                          location: location.id,
                          date,
                          screen: screen.id,
                        })}
                        aria-label={`Add a showtime on ${screen.name}`}
                        className={cn(
                          buttonVariants({ variant: 'ghost', size: 'icon-sm' }),
                        )}
                      />
                    }
                  >
                    <Plus />
                  </TooltipTrigger>
                  <TooltipContent>Add a showtime</TooltipContent>
                </Tooltip>
              )}
            </div>
            <Lane
              label={`${screen.name} showtimes`}
              showtimes={showtimes.filter(
                ({ screenId }) => screenId === screen.id,
              )}
              board={board}
              timeZone={location.timezone}
              now={now}
            />
          </section>
        ))}
      </div>
    </BoardScroller>
  );
}

function ShowtimeRow({
  showtime: { id, movie, screen, status, startsAt, seats },
  timeZone,
}: {
  showtime: ShowtimeView;
  timeZone: string;
}) {
  return (
    <li>
      <Link
        href={`/showtimes/${id}`}
        className="flex items-center gap-4 rounded-md py-3 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <span className="w-12 text-lg font-semibold tabular-nums">
          {timeIn(timeZone, new Date(startsAt))}
        </span>
        <Poster title={movie.title} url={movie.posterUrl} className="w-11" />
        <span className="min-w-0 flex-1">
          <span className="block font-semibold wrap-anywhere">
            {movie.title}
          </span>
          <span className="text-sm text-muted-foreground">
            {screen.name},{' '}
            {status === 'published' ? `${seats.sold} sold` : status}
          </span>
        </span>
      </Link>
    </li>
  );
}

function ShowtimeList({
  showtimes,
  timeZone,
}: {
  showtimes: ShowtimeView[];
  timeZone: string;
}) {
  return (
    <ul className="divide-y">
      {showtimes.map((showtime) => (
        <ShowtimeRow
          key={showtime.id}
          showtime={showtime}
          timeZone={timeZone}
        />
      ))}
    </ul>
  );
}

function Day({
  location,
  date,
  canEdit,
  now,
}: {
  location: Location;
  date: string;
  canEdit: boolean;
  now: number;
}) {
  const screens = useScreens(location.id);
  const day = useShowtimes(location.id, date);
  const failed = [screens, day].find(({ error, data }) => error && !data);

  if (failed) {
    return (
      <LoadError
        what="The showtimes"
        error={failed.error!}
        onRetry={() => void failed.refetch()}
      />
    );
  }
  if (!screens.data || !day.data) {
    return <Skeleton aria-busy className="h-80" />;
  }

  const running = day.data.filter(({ status }) => status !== 'cancelled');
  const cancelled = day.data.filter(({ status }) => status === 'cancelled');
  // An archived screen stays on the board while it still has something on.
  const lanes = screens.data.filter(
    ({ id, archivedAt }) =>
      !archivedAt || running.some(({ screenId }) => screenId === id),
  );

  if (!lanes.length) {
    return (
      <div className="grid justify-items-start gap-3">
        <p className="text-lg text-muted-foreground">
          {location.name} has no screens to show movies on yet.
        </p>
        {canEdit && (
          <TextLink href={`/locations/${location.id}`}>Add a screen</TextLink>
        )}
      </div>
    );
  }
  return (
    <>
      {running.length === 0 && (
        <p className="text-lg text-muted-foreground">
          Nothing is scheduled for this day.
        </p>
      )}
      <div className="hidden md:block">
        <DayBoard
          location={location}
          date={date}
          screens={lanes}
          showtimes={running}
          canAdd={
            canEdit && date >= localDate(location.timezone, new Date(now))
          }
          now={now}
        />
      </div>
      <div className="md:hidden">
        <ShowtimeList showtimes={running} timeZone={location.timezone} />
      </div>
      {cancelled.length > 0 && (
        <section>
          <h2 className="border-b border-input pb-3 text-xl font-semibold">
            Cancelled
          </h2>
          <ShowtimeList showtimes={cancelled} timeZone={location.timezone} />
        </section>
      )}
    </>
  );
}

export function Showtimes() {
  const { data: session } = useSession();
  const { data: locations, error, refetch } = useLocations(false);
  const params = useSearchParams();
  const now = useNow();
  if (!session?.organization) return null;

  const canEdit = canManage(session.organization);
  const location =
    locations?.find(({ id }) => id === params.get('location')) ??
    locations?.[0];
  const today = location && localDate(location.timezone, new Date(now));
  const date = params.get('date') ?? today;

  // Kept in the address, so a day can be shared, reloaded and gone back to.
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
          Showtimes
        </h1>
        {location && date && (
          <div className="flex flex-wrap gap-3">
            {locations!.length > 1 && (
              <LocationSelect
                locations={locations!}
                value={location.id}
                onChange={(id) => show({ location: id })}
              />
            )}
            {canEdit && (
              <Link
                href={newShowtimeHref({
                  location: location.id,
                  date: date < today! ? today! : date,
                })}
                className={cn(buttonVariants())}
              >
                <Plus />
                Add showtime
              </Link>
            )}
          </div>
        )}
      </header>
      {location && date ? (
        <>
          <Week
            date={date}
            today={today!}
            onChange={(day) => show({ date: day })}
          />
          <Day
            key={location.id}
            location={location}
            date={date}
            canEdit={canEdit}
            now={now}
          />
        </>
      ) : locations ? (
        <div className="grid justify-items-start gap-3">
          <p className="text-lg text-muted-foreground">
            Showtimes run on the screens at your locations, and there are none
            yet.
          </p>
          {canEdit && <TextLink href="/locations">Add a location</TextLink>}
        </div>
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
