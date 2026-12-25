'use client';

import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'next/navigation';
import { useRef } from 'react';
import { Header, Page } from '@/components/header';
import { Notice } from '@/components/notice';
import { Poster } from '@/components/poster';
import { Ticket } from '@/components/ticket/ticket';
import { NativeSelect } from '@/components/ui/native-select';
import { Skeleton } from '@/components/ui/skeleton';
import { api } from '@/lib/api-client';
import { formatRuntime, upcomingDates } from '@/lib/time';
import type { Location, Movie } from '@/lib/types';
import { cn } from '@/lib/utils';
import { DayPicker } from './day-picker';
import { PosterRail } from './poster-rail';
import { Showtimes } from './showtimes';

export function Films() {
  const locations = useQuery({
    queryKey: ['locations'],
    queryFn: api.locations,
  });
  const params = useSearchParams();
  const location =
    locations.data?.find(({ id }) => id === params.get('cinema')) ??
    locations.data?.[0];

  /** Kept in the address, so coming back from the seats finds the same film and day. */
  const choose = (changes: Record<string, string>) => {
    const next = new URLSearchParams(window.location.search);
    for (const [name, value] of Object.entries(changes)) next.set(name, value);
    window.history.replaceState(null, '', `?${next}`);
  };

  return (
    <Page>
      <Header>
        {location && (
          <div className="w-44 sm:w-52">
            <NativeSelect
              aria-label="Cinema"
              value={location.id}
              onChange={(event) => choose({ cinema: event.target.value })}
              className="rounded-full border-2 border-foreground pl-4 font-semibold"
            >
              {locations.data!.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </NativeSelect>
          </div>
        )}
      </Header>
      <main>
        {locations.isError || (locations.data && !location) ? (
          <Notice
            title="We can’t show the films right now"
            onRetry={() => locations.refetch()}
          >
            Check your connection, or come back in a few minutes.
          </Notice>
        ) : location ? (
          <Programme
            key={location.id}
            location={location}
            movieId={params.get('film')}
            chosenDate={params.get('date')}
            onChoose={choose}
          />
        ) : (
          <Loading />
        )}
      </main>
    </Page>
  );
}

function Programme({
  location,
  movieId,
  chosenDate,
  onChoose,
}: {
  location: Location;
  movieId: string | null;
  chosenDate: string | null;
  onChoose: (changes: Record<string, string>) => void;
}) {
  const movies = useQuery({
    queryKey: ['movies', location.id],
    queryFn: () => api.movies(location.id),
  });
  const top = useRef<HTMLElement>(null);

  if (movies.isError) {
    return (
      <Notice
        title="We can’t show the films right now"
        onRetry={() => movies.refetch()}
      >
        Check your connection, or come back in a few minutes.
      </Notice>
    );
  }
  if (!movies.data) return <Loading />;
  if (!movies.data.length) {
    return (
      <div className="py-16">
        <h1 className="type-heading text-4xl">Nothing showing yet</h1>
        <p className="mt-4 text-lg">
          New films at {location.name} will appear here.
        </p>
      </div>
    );
  }

  const movie = movies.data.find(({ id }) => id === movieId) ?? movies.data[0];
  const dates = upcomingDates(location.timezone);
  const date = dates.find((day) => day === chosenDate) ?? dates[0];

  return (
    <>
      <PosterRail
        movies={movies.data}
        selected={movie}
        onSelect={(film) => onChoose({ film })}
      />
      <section
        ref={top}
        className="grid grid-cols-[minmax(0,1fr)] items-center gap-10 md:grid-cols-[auto_minmax(0,1fr)] lg:gap-18"
      >
        <Ticket
          key={movie.id}
          movie={movie}
          className="hidden [--w:240px] md:block lg:[--w:300px]"
        />
        <div>
          <h1 className="type-heading text-4xl sm:text-5xl lg:text-7xl">
            {movie.title}
          </h1>
          <p className="mt-4 font-semibold">
            {[
              movie.genres.join(', '),
              formatRuntime(movie.runtimeMinutes),
              movie.rating,
            ]
              .filter(Boolean)
              .join(', ')}
          </p>
          {movie.synopsis && (
            <p className="mt-3 max-w-prose lg:text-lg">{movie.synopsis}</p>
          )}
          <DayPicker
            dates={dates}
            selected={date}
            onSelect={(day) => onChoose({ date: day })}
          />
          <Showtimes location={location} movie={movie} date={date} />
        </div>
      </section>
      <PosterGrid
        movies={movies.data}
        selected={movie}
        onSelect={(film) => {
          onChoose({ film });
          top.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }}
      />
    </>
  );
}

function PosterGrid({
  movies,
  selected,
  onSelect,
}: {
  movies: Movie[];
  selected: Movie;
  onSelect: (id: string) => void;
}) {
  return (
    <ul
      aria-label="Films"
      className="mt-14 hidden grid-cols-4 gap-6 md:grid lg:grid-cols-6"
    >
      {movies.map(({ id, title, posterUrl }, i) => (
        <li
          key={id}
          className="arrive"
          style={{ '--i': i } as React.CSSProperties}
        >
          <button
            type="button"
            aria-pressed={id === selected.id}
            onClick={() => onSelect(id)}
            className="group flex w-full cursor-pointer flex-col gap-3 text-left leading-tight font-semibold outline-none"
          >
            <Poster
              title={title}
              url={posterUrl}
              className={cn(
                'w-full outline-3 outline-offset-4 outline-transparent transition-[outline-color,translate] duration-200 group-hover:-translate-y-1 group-focus-visible:outline-ring',
                id === selected.id && 'outline-foreground',
              )}
            />
            {title}
          </button>
        </li>
      ))}
    </ul>
  );
}

export function Loading() {
  return (
    <div
      role="status"
      className="grid items-center gap-10 md:grid-cols-[auto_minmax(0,1fr)] lg:gap-18"
    >
      <span className="sr-only">Loading</span>
      <Skeleton className="mx-auto aspect-2/3 w-56 rounded-xl md:w-60 lg:w-75" />
      <div className="space-y-5">
        <Skeleton className="h-14 w-4/5" />
        <Skeleton className="h-5 w-1/2" />
        <Skeleton className="h-16 w-full max-w-lg" />
      </div>
    </div>
  );
}
