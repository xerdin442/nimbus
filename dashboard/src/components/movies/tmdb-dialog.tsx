'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { FormError } from '@/components/shared/field';
import { LoadingButton } from '@/components/shared/loading-button';
import { DemoOnly } from '@/components/site-provider';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useKeepMovie } from '@/hooks/use-movies';
import { useRouter } from '@/hooks/use-navigation';
import { api } from '@/lib/api';
import { ApiError } from '@/lib/api-client';
import { errorMessage } from '@/lib/errors';
import { useModeStore } from '@/lib/store';
import type { TmdbResult } from '@/lib/types';
import { Poster } from './poster';

function Result({
  result: { title, releaseDate, overview, posterUrl },
  importing,
  disabled,
  onImport,
}: {
  result: TmdbResult;
  importing: boolean;
  disabled: boolean;
  onImport: () => void;
}) {
  return (
    <li className="flex items-center gap-4 py-3">
      <Poster title={title} url={posterUrl} className="w-14 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold wrap-anywhere">
          {title}{' '}
          {releaseDate && (
            <span className="ml-1 font-normal text-muted-foreground">
              {releaseDate.slice(0, 4)}
            </span>
          )}
        </p>
        <p className="line-clamp-2 text-muted-foreground">{overview}</p>
      </div>
      <LoadingButton
        variant="outline"
        loading={importing}
        disabled={disabled}
        onClick={onImport}
        aria-label={`Import ${title}`}
      >
        Import
      </LoadingButton>
    </li>
  );
}

function Search() {
  const mode = useModeStore((state) => state.mode);
  const keepMovie = useKeepMovie();
  const router = useRouter();
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');

  const search = useQuery({
    queryKey: ['tmdb', mode, query],
    queryFn: () => api.movies.searchTmdb(mode, query),
    enabled: query !== '',
    retry: false,
  });
  const add = useMutation({
    mutationFn: (tmdbId: number) => api.movies.importFromTmdb(mode, tmdbId),
    onSuccess: async (movie) => {
      await keepMovie(mode, movie);
      toast.success(`${movie.title} added`);
      router.push(`/movies/${movie.id}`);
    },
    onError: (error) => {
      if (
        error instanceof ApiError &&
        error.code === 'movie_already_imported'
      ) {
        toast.info('You already have this one. Here it is.');
        router.push(`/movies/${String(error.details?.movieId)}`);
      }
    },
  });
  const error = search.error ?? add.error;

  return (
    <>
      <form
        role="search"
        className="flex gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          add.reset();
          setQuery(text.trim());
        }}
      >
        <Input
          type="search"
          aria-label="Movie title"
          placeholder="Movie title"
          maxLength={200}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        <LoadingButton
          type="submit"
          className="h-11"
          loading={search.isFetching}
        >
          Search
        </LoadingButton>
      </form>
      <DemoOnly>
        <p className="text-muted-foreground">
          This demo searches a few made-up films. Try “night”.
        </p>
      </DemoOnly>
      <FormError message={error ? errorMessage(error) : undefined} />
      <div aria-live="polite">
        {search.data?.length === 0 && (
          <p>
            Nothing on TMDB matches “{query}”. Check the spelling, or add the
            movie by hand.
          </p>
        )}
        {Boolean(search.data?.length) && (
          <ul className="-mx-2 max-h-[46dvh] divide-y overflow-y-auto px-2">
            {search.data!.map((result) => (
              <Result
                key={result.tmdbId}
                result={result}
                importing={add.isPending && add.variables === result.tmdbId}
                disabled={add.isPending}
                onImport={() => add.mutate(result.tmdbId)}
              />
            ))}
          </ul>
        )}
      </div>
    </>
  );
}

export function TmdbDialog({ trigger }: { trigger: React.ReactElement }) {
  return (
    <Dialog>
      <DialogTrigger render={trigger} />
      <DialogContent className="grid-cols-[minmax(0,1fr)] sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Import from TMDB</DialogTitle>
          <DialogDescription>
            Brings in the poster, synopsis, running time and trailer. You can
            edit them after.
          </DialogDescription>
        </DialogHeader>
        <Search />
        <p className="text-xs text-muted-foreground">
          This product uses the TMDB API but is not endorsed or certified by
          TMDB.
        </p>
      </DialogContent>
    </Dialog>
  );
}
