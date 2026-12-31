'use client';

import { Plus } from 'lucide-react';
import { ScreenDialog } from '@/components/screens/screen-dialog';
import { SeatMap } from '@/components/screens/seat-map';
import { ArchiveButton } from '@/components/shared/archive-button';
import { Link } from '@/components/shared/link';
import { LoadError } from '@/components/shared/load-error';
import { TextLink } from '@/components/shared/text-link';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  LOCATIONS_KEY,
  locationKey,
  screenKey,
  screensKey,
  useLocation,
  useScreens,
  useSeatLayout,
} from '@/hooks/use-locations';
import { useRouter } from '@/hooks/use-navigation';
import { useSession } from '@/hooks/use-session';
import { canManage, canManageAllLocations } from '@/lib/access';
import { api } from '@/lib/api';
import type { CinemaScreen, Location, Membership } from '@/lib/types';
import { LocationDialog } from './location-dialog';

function ScreenCard({ screen }: { screen: CinemaScreen }) {
  const { data: layout } = useSeatLayout(screen.id);

  return (
    <li>
      <Link
        href={`/locations/${screen.locationId}/screens/${screen.id}`}
        className="group flex h-full flex-col gap-4 rounded-xl bg-card p-5 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <div className="grid h-44 place-items-center">
          {layout ? (
            <SeatMap
              layout={layout}
              className="size-full transition-transform duration-300 group-hover:scale-[1.03]"
            />
          ) : layout === null ? (
            <p className="text-muted-foreground">No seats drawn yet</p>
          ) : (
            <Skeleton className="size-full" />
          )}
        </div>
        <div className="mt-auto flex items-baseline justify-between gap-4">
          <h3 className="text-lg font-semibold wrap-anywhere">{screen.name}</h3>
          <p className="shrink-0 text-sm text-muted-foreground">
            {[screen.format, layout && `${layout.capacity} seats`]
              .filter(Boolean)
              .join(', ')}
          </p>
        </div>
      </Link>
    </li>
  );
}

function Screens({
  location,
  membership,
}: {
  location: Location;
  membership: Membership;
}) {
  const { data: screens, error, refetch } = useScreens(location.id);
  const router = useRouter();
  const canEdit = canManage(membership);

  if (!screens) {
    return error ? (
      <LoadError
        what="The screens"
        error={error}
        onRetry={() => void refetch()}
      />
    ) : (
      <Skeleton aria-busy className="h-64" />
    );
  }

  const active = screens.filter(({ archivedAt }) => !archivedAt);
  const archived = screens.filter(({ archivedAt }) => archivedAt);

  return (
    <>
      <section className="grid gap-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className="text-xl font-semibold">Screens</h2>
          {canEdit && !location.archivedAt && (
            <ScreenDialog
              locationId={location.id}
              trigger={
                <Button>
                  <Plus />
                  Add screen
                </Button>
              }
              onSaved={({ id }) =>
                router.push(`/locations/${location.id}/screens/${id}`)
              }
            />
          )}
        </div>
        {active.length ? (
          <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {active.map((screen) => (
              <ScreenCard key={screen.id} screen={screen} />
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground">
            {canEdit && !location.archivedAt
              ? 'No screens yet. Add one, then draw where its seats are.'
              : 'No screens yet.'}
          </p>
        )}
      </section>
      {canEdit && archived.length > 0 && (
        <section>
          <h2 className="border-b border-input pb-3 text-xl font-semibold">
            Archived screens
          </h2>
          <ul className="divide-y">
            {archived.map(({ id, name }) => (
              <li key={id} className="flex items-center gap-4 py-4">
                <p className="min-w-0 flex-1 font-semibold wrap-anywhere">
                  {name}
                </p>
                <ArchiveButton
                  name={name}
                  archived
                  setArchived={(value) => api.screens.setArchived(id, value)}
                  queryKeys={[screensKey(location.id), screenKey(id)]}
                />
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

export function LocationDetails({ id }: { id: string }) {
  const { data: session } = useSession();
  const { data: location, error, refetch } = useLocation(id);
  if (!session?.organization) return null;
  const membership = session.organization;

  if (!location) {
    return error ? (
      <LoadError
        what="This location"
        error={error}
        onRetry={() => void refetch()}
      />
    ) : (
      <Skeleton aria-busy className="h-40" />
    );
  }

  return (
    <div className="grid gap-12">
      <header className="grid gap-5">
        <TextLink href="/locations" className="justify-self-start text-sm">
          All locations
        </TextLink>
        <h1 className="unsqueeze type-heading text-4xl wrap-anywhere sm:text-6xl">
          {location.name}
        </h1>
        <div className="flex flex-wrap items-end justify-between gap-6">
          <address className="text-muted-foreground not-italic">
            {location.address}, {location.city}
            <br />
            {location.phone && (
              <>
                {location.phone}
                <br />
              </>
            )}
            {location.timezone.replaceAll('_', ' ')} time
          </address>
          <div className="flex gap-3">
            {canManage(membership) && (
              <LocationDialog
                location={location}
                trigger={<Button variant="outline">Edit</Button>}
              />
            )}
            {canManageAllLocations(membership) && (
              <ArchiveButton
                name={location.name}
                archived={Boolean(location.archivedAt)}
                description="Customers will no longer see it, and it stops counting toward your plan. Its screens are kept, and you can restore it later."
                setArchived={(archived) =>
                  api.locations.setArchived(location.id, archived)
                }
                queryKeys={[LOCATIONS_KEY, locationKey(location.id)]}
              />
            )}
          </div>
        </div>
        {location.archivedAt && (
          <p className="rounded-lg bg-card px-4 py-3 text-sm">
            This location is archived. Restore it to add screens.
          </p>
        )}
      </header>
      <Screens location={location} membership={membership} />
    </div>
  );
}
