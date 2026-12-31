'use client';

import { ChevronRight, Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ArchiveButton } from '@/components/shared/archive-button';
import { Link } from '@/components/shared/link';
import { LoadError } from '@/components/shared/load-error';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  LOCATIONS_KEY,
  locationKey,
  useLocations,
} from '@/hooks/use-locations';
import { useRouter } from '@/hooks/use-navigation';
import { useSession } from '@/hooks/use-session';
import { canManageAllLocations } from '@/lib/access';
import { api } from '@/lib/api';
import { timeIn } from '@/lib/time-zones';
import type { Location } from '@/lib/types';
import { LocationDialog } from './location-dialog';

const MINUTE_MS = 60_000;

/** The time on the wall at each location, which is the clock its showtimes follow. */
const useNow = () => {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), MINUTE_MS / 4);
    return () => clearInterval(timer);
  }, []);
  return now;
};

function LocationRow({ location, now }: { location: Location; now: Date }) {
  return (
    <li>
      <Link
        href={`/locations/${location.id}`}
        className="group flex items-center gap-4 py-6 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <div className="min-w-0 flex-1">
          <h2 className="type-heading text-2xl wrap-anywhere sm:text-3xl">
            {location.name}
          </h2>
          <p className="mt-1.5 text-muted-foreground">
            {location.address}, {location.city}
          </p>
        </div>
        <p className="shrink-0 text-right text-sm text-muted-foreground max-sm:hidden">
          <span className="block text-lg font-semibold text-foreground tabular-nums">
            {timeIn(location.timezone, now)}
          </span>
          local time
        </p>
        <ChevronRight
          aria-hidden
          className="size-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-1"
        />
      </Link>
    </li>
  );
}

function ArchivedLocations() {
  const { data } = useLocations(true);
  if (!data?.length) return null;

  return (
    <section>
      <h2 className="border-b border-input pb-3 text-xl font-semibold">
        Archived
      </h2>
      <ul className="divide-y">
        {data.map(({ id, name, address, city }) => (
          <li key={id} className="flex flex-wrap items-center gap-4 py-4">
            <div className="min-w-48 flex-1">
              <p className="font-semibold wrap-anywhere">{name}</p>
              <p className="text-sm text-muted-foreground">
                {address}, {city}
              </p>
            </div>
            <ArchiveButton
              name={name}
              archived
              setArchived={(archived) =>
                api.locations.setArchived(id, archived)
              }
              queryKeys={[LOCATIONS_KEY, locationKey(id)]}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Locations() {
  const { data: session } = useSession();
  const { data: locations, error, refetch } = useLocations(false);
  const router = useRouter();
  const now = useNow();
  if (!session?.organization) return null;

  const canAdd = canManageAllLocations(session.organization);
  const addButton = (
    <LocationDialog
      trigger={
        <Button>
          <Plus />
          Add location
        </Button>
      }
      onSaved={({ id }) => router.push(`/locations/${id}`)}
    />
  );

  return (
    <div className="grid gap-10">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="unsqueeze type-heading text-4xl sm:text-6xl">
          Locations
        </h1>
        {canAdd && Boolean(locations?.length) && addButton}
      </header>
      {locations?.length ? (
        <ul className="divide-y border-y">
          {locations.map((location) => (
            <LocationRow key={location.id} location={location} now={now} />
          ))}
        </ul>
      ) : locations ? (
        <div className="grid justify-items-start gap-4">
          <p className="max-w-[52ch] text-lg text-muted-foreground">
            {canAdd
              ? 'Add your first cinema building. Then you can give it screens and draw where the seats are.'
              : 'There are no open locations to show you.'}
          </p>
          {canAdd && addButton}
        </div>
      ) : error ? (
        <LoadError
          what="Your locations"
          error={error}
          onRetry={() => void refetch()}
        />
      ) : (
        <div aria-busy className="grid gap-4">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
      )}
      {canAdd && <ArchivedLocations />}
    </div>
  );
}
