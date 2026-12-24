'use client';

import { ArchiveButton } from '@/components/shared/archive-button';
import { LoadError } from '@/components/shared/load-error';
import { TextLink } from '@/components/shared/text-link';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  screenKey,
  screensKey,
  useLocation,
  useScreen,
  useSeatLayout,
} from '@/hooks/use-locations';
import { useSession } from '@/hooks/use-session';
import { canManage } from '@/lib/access';
import { api } from '@/lib/api';
import { gridFromLayout, inferSkippedLetters } from '@/lib/seat-grid';
import { LayoutEditor } from './layout-editor';
import { ScreenDialog } from './screen-dialog';
import { SeatCanvas } from './seat-canvas';

function Layout({ screenId, canEdit }: { screenId: string; canEdit: boolean }) {
  const { data: layout, error, refetch } = useSeatLayout(screenId);

  if (layout === undefined) {
    return error ? (
      <LoadError
        what="The seat layout"
        error={error}
        onRetry={() => void refetch()}
      />
    ) : (
      <Skeleton aria-busy className="h-96" />
    );
  }
  if (canEdit) return <LayoutEditor screenId={screenId} layout={layout} />;
  if (!layout) {
    return <p className="text-muted-foreground">No seats drawn yet.</p>;
  }
  return (
    <div className="grid gap-3">
      <p>
        <span className="type-heading text-4xl">{layout.capacity}</span> seats
      </p>
      <SeatCanvas
        grid={gridFromLayout(layout)}
        skipped={inferSkippedLetters(
          layout.seats.map(({ rowLabel }) => rowLabel),
        )}
      />
    </div>
  );
}

export function ScreenDetails({ id }: { id: string }) {
  const { data: session } = useSession();
  const { data: screen, error, refetch } = useScreen(id);
  const { data: location } = useLocation(screen?.locationId ?? '');
  if (!session?.organization) return null;
  const canEdit = canManage(session.organization);

  if (!screen) {
    return error ? (
      <LoadError
        what="This screen"
        error={error}
        onRetry={() => void refetch()}
      />
    ) : (
      <Skeleton aria-busy className="h-40" />
    );
  }

  return (
    <div className="grid gap-10">
      <header className="grid gap-5">
        <TextLink
          href={`/locations/${screen.locationId}`}
          className="justify-self-start text-sm"
        >
          {location?.name ?? 'Back to the location'}
        </TextLink>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h1 className="unsqueeze type-heading text-4xl wrap-anywhere sm:text-6xl">
            {screen.name}
            {screen.format && (
              <span className="ml-3 text-xl font-semibold tracking-normal text-muted-foreground sm:text-2xl">
                {screen.format}
              </span>
            )}
          </h1>
          {canEdit && (
            <div className="flex gap-3">
              <ScreenDialog
                locationId={screen.locationId}
                screen={screen}
                trigger={<Button variant="outline">Edit</Button>}
              />
              <ArchiveButton
                name={screen.name}
                archived={Boolean(screen.archivedAt)}
                description="It stops counting toward your plan. Its layout is kept, and you can restore it later."
                setArchived={(archived) =>
                  api.screens.setArchived(screen.id, archived)
                }
                queryKeys={[
                  screensKey(screen.locationId),
                  screenKey(screen.id),
                ]}
              />
            </div>
          )}
        </div>
        {screen.archivedAt && (
          <p className="rounded-lg bg-card px-4 py-3 text-sm">
            This screen is archived.
          </p>
        )}
      </header>
      <Layout screenId={screen.id} canEdit={canEdit && !screen.archivedAt} />
    </div>
  );
}
