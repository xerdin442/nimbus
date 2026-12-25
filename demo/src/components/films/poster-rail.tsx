'use client';

import { useEffect, useRef } from 'react';
import { Poster } from '@/components/poster';
import type { Movie } from '@/lib/types';
import { cn } from '@/lib/utils';

/** How long the rail has to rest before the film in the middle counts as chosen. */
const SETTLE_MS = 120;

/** On a phone, swiping the posters chooses the film. */
export function PosterRail({
  movies,
  selected,
  onSelect,
}: {
  movies: Movie[];
  selected: Movie;
  onSelect: (id: string) => void;
}) {
  const rail = useRef<HTMLUListElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const center = (index: number, behavior: ScrollBehavior) => {
    const item = rail.current!.children[index] as HTMLElement;
    rail.current!.scrollTo({
      left:
        item.offsetLeft - (rail.current!.clientWidth - item.offsetWidth) / 2,
      behavior,
    });
  };

  // Starts on the film in the address. After that the rail leads.
  const start = useRef(movies.findIndex(({ id }) => id === selected.id));
  useEffect(() => {
    center(start.current, 'instant');
    return () => clearTimeout(timer.current);
  }, []);

  const onScroll = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      // Hidden on wider screens, where it has no width.
      if (!rail.current?.clientWidth) return;
      const middle = rail.current.scrollLeft + rail.current.clientWidth / 2;
      const distances = [...rail.current.children].map((child) => {
        const { offsetLeft, offsetWidth } = child as HTMLElement;
        return Math.abs(offsetLeft + offsetWidth / 2 - middle);
      });
      const { id } = movies[distances.indexOf(Math.min(...distances))];
      if (id !== selected.id) onSelect(id);
    }, SETTLE_MS);
  };

  return (
    <ul
      ref={rail}
      aria-label="Films"
      onScroll={onScroll}
      className="no-scrollbar relative -mx-4 mb-6 flex snap-x snap-mandatory gap-4 overflow-x-auto px-[calc(50%-6.5rem)] pt-1 pb-3 md:hidden"
    >
      {movies.map(({ id, title, posterUrl }, i) => (
        <li
          key={id}
          className="arrive w-52 shrink-0 snap-center"
          style={{ '--i': i } as React.CSSProperties}
        >
          <button
            type="button"
            aria-label={title}
            aria-pressed={id === selected.id}
            onClick={() => center(i, 'smooth')}
            className={cn(
              'paper block w-full rounded-xl p-2 transition-[scale,opacity] duration-300 outline-none focus-visible:ring-3 focus-visible:ring-primary',
              id !== selected.id && 'scale-92 opacity-60',
            )}
          >
            <Poster title={title} url={posterUrl} />
          </button>
        </li>
      ))}
    </ul>
  );
}
