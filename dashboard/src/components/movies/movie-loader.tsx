'use client';

import { LoadError } from '@/components/shared/load-error';
import { Skeleton } from '@/components/ui/skeleton';
import { useMovie } from '@/hooks/use-movies';
import { ApiError } from '@/lib/api-client';
import { useModeStore } from '@/lib/store';
import type { Movie } from '@/lib/types';

/** Loads one movie, and says why when it isn't in the current mode. */
export function MovieLoader({
  id,
  children,
}: {
  id: string;
  children: (movie: Movie) => React.ReactNode;
}) {
  const { data: movie, error, refetch } = useMovie(id);
  const mode = useModeStore((state) => state.mode);

  if (movie) return children(movie);
  if (error instanceof ApiError && error.status === 404) {
    return (
      <div className="grid justify-items-start gap-3">
        <h1 className="type-heading text-4xl">Not in {mode} mode</h1>
        <p className="max-w-[52ch] text-muted-foreground">
          Test and live movies are kept apart, and this one isn’t here. Switch
          modes to look for it.
        </p>
      </div>
    );
  }
  if (error) {
    return (
      <LoadError
        what="This movie"
        error={error}
        onRetry={() => void refetch()}
      />
    );
  }
  return <Skeleton aria-busy className="h-96" />;
}
