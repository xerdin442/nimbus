'use client';

import { Play } from 'lucide-react';
import { ArchiveButton } from '@/components/shared/archive-button';
import { Link } from '@/components/shared/link';
import { TextLink } from '@/components/shared/text-link';
import { buttonVariants } from '@/components/ui/button';
import { movieKey, moviesKey } from '@/hooks/use-movies';
import { useSession } from '@/hooks/use-session';
import { canManage, canManageAllLocations } from '@/lib/access';
import { api } from '@/lib/api';
import { formatRuntime, languageName } from '@/lib/movies';
import { cn } from '@/lib/utils';
import { useModeStore } from '@/lib/store';
import type { Membership, Movie } from '@/lib/types';
import { MovieLoader } from './movie-loader';
import { Poster } from './poster';

function Details({
  movie,
  membership,
}: {
  movie: Movie;
  membership: Membership;
}) {
  const mode = useModeStore((state) => state.mode);
  const { id, title, synopsis, rating, language, genres, trailerUrl } = movie;
  const canEdit = canManage(membership);
  const facts = [
    ['Running time', formatRuntime(movie.runtimeMinutes)],
    ['Age rating', rating],
    ['Language', language && languageName(language)],
    ['Genres', genres.join(', ')],
  ];

  return (
    <article className="grid items-start gap-8 md:grid-cols-[minmax(12rem,20rem)_minmax(0,1fr)] md:gap-14">
      <Poster
        title={title}
        url={movie.posterUrl}
        className="w-48 shadow-[0_0_32px_-14px_var(--tungsten)] md:w-full"
      />
      <div className="grid gap-8">
        <h1 className="unsqueeze type-heading text-4xl wrap-anywhere sm:text-6xl">
          {title}
        </h1>
        {movie.archivedAt && (
          <p className="rounded-lg bg-card px-4 py-3 text-sm">
            This movie is archived. Restore it to schedule more showtimes.
          </p>
        )}
        <dl className="grid grid-cols-2 gap-x-8 gap-y-5 border-y py-6 xl:grid-cols-4">
          {facts.map(([name, value]) => (
            <div key={name}>
              <dt className="text-sm text-muted-foreground">{name}</dt>
              <dd className="mt-0.5 font-semibold wrap-anywhere">
                {value || 'Not set'}
              </dd>
            </div>
          ))}
        </dl>
        <p className="max-w-[65ch] text-lg whitespace-pre-line">
          {synopsis || (
            <span className="text-muted-foreground">No synopsis yet.</span>
          )}
        </p>
        <div className="flex flex-wrap gap-3">
          {trailerUrl && (
            <a
              href={trailerUrl}
              target="_blank"
              rel="noreferrer"
              className={cn(buttonVariants())}
            >
              <Play />
              Watch trailer
            </a>
          )}
          {canEdit && !movie.archivedAt && (
            <Link
              href={`/showtimes/new?movie=${id}`}
              className={cn(buttonVariants({ variant: 'outline' }))}
            >
              Add showtime
            </Link>
          )}
          {canEdit && (
            <Link
              href={`/movies/${id}/edit`}
              className={cn(buttonVariants({ variant: 'outline' }))}
            >
              Edit
            </Link>
          )}
          {canManageAllLocations(membership) && (
            <ArchiveButton
              name={title}
              archived={Boolean(movie.archivedAt)}
              description="It leaves your movie list. Its details are kept, and you can restore it later."
              setArchived={(archived) =>
                api.movies.setArchived(mode, id, archived)
              }
              queryKeys={[moviesKey(mode), movieKey(mode, id)]}
            />
          )}
        </div>
      </div>
    </article>
  );
}

export function MovieDetails({ id }: { id: string }) {
  const { data: session } = useSession();
  if (!session?.organization) return null;
  const membership = session.organization;

  return (
    <div className="grid gap-6">
      <TextLink href="/movies" className="justify-self-start text-sm">
        All movies
      </TextLink>
      <MovieLoader id={id}>
        {(movie) => <Details movie={movie} membership={membership} />}
      </MovieLoader>
    </div>
  );
}
