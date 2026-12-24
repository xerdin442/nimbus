'use client';

import { LoadError } from '@/components/shared/load-error';
import { NotInMode } from '@/components/shared/not-in-mode';
import { TextLink } from '@/components/shared/text-link';
import { Skeleton } from '@/components/ui/skeleton';
import { useLocation } from '@/hooks/use-locations';
import { useShowtime } from '@/hooks/use-showtimes';
import { ApiError } from '@/lib/api-client';
import type { Location, ShowtimeView } from '@/lib/types';

/** Loads a showtime and its location, whose clock it runs by. */
export function ShowtimeLoader({
  id,
  children,
}: {
  id: string;
  children: (showtime: ShowtimeView, location: Location) => React.ReactNode;
}) {
  const showtime = useShowtime(id);
  const location = useLocation(showtime.data?.locationId ?? '');
  const failed = [showtime, location].find(({ error, data }) => error && !data);

  if (showtime.data && location.data) {
    return children(showtime.data, location.data);
  }
  if (failed?.error instanceof ApiError && failed.error.status === 404) {
    return (
      <div className="grid gap-6">
        <TextLink href="/showtimes" className="justify-self-start text-sm">
          All showtimes
        </TextLink>
        <NotInMode what="showtimes" />
      </div>
    );
  }
  if (failed) {
    return (
      <LoadError
        what="This showtime"
        error={failed.error!}
        onRetry={() => void failed.refetch()}
      />
    );
  }
  return <Skeleton aria-busy className="h-96" />;
}
