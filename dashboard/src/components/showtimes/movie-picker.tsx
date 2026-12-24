'use client';

import { useState } from 'react';
import { Poster } from '@/components/movies/poster';
import { Input } from '@/components/ui/input';
import { formatRuntime } from '@/lib/movies';
import type { Movie } from '@/lib/types';

/** Lists longer than this get a box to narrow them down. */
const FILTER_FROM = 8;

export function MoviePicker({
  movies,
  value,
  error,
  onChange,
}: {
  movies: Movie[];
  value: string;
  error?: string;
  onChange: (movieId: string) => void;
}) {
  const [filter, setFilter] = useState('');
  const words = filter.trim().toLowerCase();
  const shown = movies.filter(({ title }) =>
    title.toLowerCase().includes(words),
  );

  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-sm font-semibold">Movie</legend>
      {movies.length > FILTER_FROM && (
        <Input
          type="search"
          aria-label="Find a movie"
          placeholder="Find a movie"
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          className="mb-3 max-w-xs"
        />
      )}
      <div className="-mx-1.5 flex gap-4 overflow-x-auto px-1.5 pt-1.5 pb-3">
        {shown.map(({ id, title, posterUrl, runtimeMinutes }) => (
          <label
            key={id}
            className="group relative w-24 shrink-0 cursor-pointer"
          >
            <input
              type="radio"
              name="movie"
              value={id}
              checked={id === value}
              onChange={() => onChange(id)}
              className="peer sr-only"
            />
            <Poster
              title={title}
              url={posterUrl}
              className="opacity-60 transition-[opacity,box-shadow] group-hover:opacity-100 peer-checked:opacity-100 peer-checked:shadow-[0_0_0_3px_var(--background),0_0_0_6px_var(--tungsten)] peer-focus-visible:ring-3 peer-focus-visible:ring-ring"
            />
            <span className="mt-2 block text-sm leading-tight font-semibold wrap-anywhere">
              {title}
            </span>
            <span className="text-xs text-muted-foreground">
              {formatRuntime(runtimeMinutes)}
            </span>
          </label>
        ))}
        {!shown.length && (
          <p className="text-muted-foreground">No movie matches “{filter}”.</p>
        )}
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
    </fieldset>
  );
}
