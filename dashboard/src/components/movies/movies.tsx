'use client';

import { Plus } from 'lucide-react';
import { ArchiveButton } from '@/components/shared/archive-button';
import { Link } from '@/components/shared/link';
import { LoadError } from '@/components/shared/load-error';
import { LoadingButton } from '@/components/shared/loading-button';
import { Button, buttonVariants } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { movieKey, moviesKey, useMovies } from '@/hooks/use-movies';
import { useSession } from '@/hooks/use-session';
import { canManage, canManageAllLocations } from '@/lib/access';
import { api } from '@/lib/api';
import { formatRuntime } from '@/lib/movies';
import { cn } from '@/lib/utils';
import { useModeStore } from '@/lib/store';
import type { Movie } from '@/lib/types';
import { Poster } from './poster';
import { TmdbDialog } from './tmdb-dialog';

function MovieCard({
  movie: { id, title, posterUrl, runtimeMinutes, rating },
}: {
  movie: Movie;
}) {
  return (
    <li>
      <Link
        href={`/movies/${id}`}
        className="group block rounded-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-offset-4 focus-visible:ring-offset-background"
      >
        {/* A lightbox: it comes on when you reach for it. */}
        <Poster
          title={title}
          url={posterUrl}
          className="transition-shadow duration-300 group-hover:shadow-[0_0_0_3px_var(--tungsten),0_0_44px_-4px_var(--tungsten)]"
        />
        <h2 className="mt-3 font-semibold wrap-anywhere">{title}</h2>
        <p className="text-sm text-muted-foreground">
          {[formatRuntime(runtimeMinutes), rating].filter(Boolean).join(', ')}
        </p>
      </Link>
    </li>
  );
}

function ShowMore({
  list: { hasNextPage, isFetchingNextPage, fetchNextPage },
}: {
  list: ReturnType<typeof useMovies>;
}) {
  if (!hasNextPage) return null;
  return (
    <LoadingButton
      variant="outline"
      className="justify-self-center"
      loading={isFetchingNextPage}
      onClick={() => void fetchNextPage()}
    >
      Show more
    </LoadingButton>
  );
}

function ArchivedMovies() {
  const list = useMovies(true);
  const mode = useModeStore((state) => state.mode);
  const movies = list.data?.pages.flatMap(({ data }) => data);
  if (!movies?.length) return null;

  return (
    <section className="grid gap-4">
      <h2 className="border-b border-input pb-3 text-xl font-semibold">
        Archived
      </h2>
      <ul className="-mt-4 divide-y">
        {movies.map(({ id, title, posterUrl }) => (
          <li key={id} className="flex items-center gap-4 py-4">
            <Poster title={title} url={posterUrl} className="w-10 shrink-0" />
            <Link
              href={`/movies/${id}`}
              className="mr-auto min-w-0 font-semibold wrap-anywhere underline-offset-4 hover:underline"
            >
              {title}
            </Link>
            <ArchiveButton
              name={title}
              archived
              setArchived={(archived) =>
                api.movies.setArchived(mode, id, archived)
              }
              queryKeys={[moviesKey(mode), movieKey(mode, id)]}
            />
          </li>
        ))}
      </ul>
      <ShowMore list={list} />
    </section>
  );
}

export function Movies() {
  const { data: session } = useSession();
  const list = useMovies(false);
  const mode = useModeStore((state) => state.mode);
  if (!session?.organization) return null;

  const canAdd = canManage(session.organization);
  const movies = list.data?.pages.flatMap(({ data }) => data);
  const actions = (
    <div className="flex flex-wrap gap-3">
      <TmdbDialog
        trigger={<Button variant="outline">Import from TMDB</Button>}
      />
      <Link href="/movies/new" className={cn(buttonVariants())}>
        <Plus />
        Add movie
      </Link>
    </div>
  );

  return (
    <div className="grid gap-10">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="unsqueeze type-heading text-4xl sm:text-6xl">Movies</h1>
        {canAdd && Boolean(movies?.length) && actions}
      </header>
      {movies?.length ? (
        <>
          <ul className="grid grid-cols-2 gap-x-5 gap-y-9 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {movies.map((movie) => (
              <MovieCard key={movie.id} movie={movie} />
            ))}
          </ul>
          <ShowMore list={list} />
        </>
      ) : movies ? (
        <div className="grid justify-items-start gap-4">
          <p className="max-w-[56ch] text-lg text-muted-foreground">
            {canAdd
              ? `No movies in ${mode} mode yet. Add one here, then you can schedule its showtimes.`
              : `There are no movies in ${mode} mode yet.`}
          </p>
          {canAdd && actions}
        </div>
      ) : list.error ? (
        <LoadError
          what="Your movies"
          error={list.error}
          onRetry={() => void list.refetch()}
        />
      ) : (
        <div
          aria-busy
          className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5"
        >
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className="aspect-2/3 rounded-sm" />
          ))}
        </div>
      )}
      {canManageAllLocations(session.organization) && <ArchivedMovies />}
    </div>
  );
}
