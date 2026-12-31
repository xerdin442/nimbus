'use client';

import { useEffect, useRef } from 'react';
import { posterPalette } from '@/components/movies/poster';
import { Link } from '@/components/shared/link';
import type { boardFor } from '@/lib/schedule';
import { timeIn } from '@/lib/time-zones';
import type { ShowtimeView } from '@/lib/types';
import { cn } from '@/lib/utils';

type Board = ReturnType<typeof boardFor>;

/** Room for each hour before the board starts to scroll sideways. */
const HOUR_REM = 4.25;

/** Scrolls sideways when the hours don't fit, keeping one moment in view. */
export function BoardScroller({
  board,
  focus,
  children,
}: {
  board: Board;
  focus: string | number;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const position = board.position(focus);

  useEffect(() => {
    const { current } = ref;
    if (!current) return;
    current.scrollLeft =
      (current.scrollWidth * position) / 100 - current.clientWidth / 2;
  }, [position]);

  return (
    <div ref={ref} className="-mx-2 overflow-x-auto px-2 pb-3">
      <div
        className="grid gap-4"
        style={{ minWidth: `${board.hours.length * HOUR_REM}rem` }}
      >
        {children}
      </div>
    </div>
  );
}

const span = (board: Board, from: string, to: string) => {
  const left = board.position(from);
  return { left: `${left}%`, width: `${board.position(to) - left}%` };
};

export function Hours({ board, timeZone }: { board: Board; timeZone: string }) {
  return (
    <div
      aria-hidden
      className="flex text-xs text-muted-foreground tabular-nums"
    >
      {board.hours.map((hour) => (
        <span key={hour.toISOString()} className="flex-1">
          {timeIn(timeZone, hour)}
        </span>
      ))}
    </div>
  );
}

/** Where the clock is now, down every lane. */
export function Playhead({ board, now }: { board: Board; now: number }) {
  const left = board.position(now);
  if (left < 0 || left > 100) return null;
  return (
    <div
      aria-hidden
      style={{ left: `${left}%` }}
      className="pointer-events-none absolute inset-y-0 z-10 w-0.5 -translate-x-1/2 bg-velvet"
    >
      <span className="absolute -top-1 left-1/2 size-2.5 -translate-x-1/2 rounded-full bg-velvet" />
    </div>
  );
}

function Showing({
  showtime: { id, movie, status, startsAt, endsAt, cleanupEndsAt, seats },
  board,
  timeZone,
  isOver,
}: {
  showtime: ShowtimeView;
  board: Board;
  timeZone: string;
  isOver: boolean;
}) {
  const palette = posterPalette(movie.title);
  const isDraft = status === 'draft';
  const capacity = seats.available + seats.held + seats.sold;

  return (
    <li>
      <Link
        href={`/showtimes/${id}`}
        style={{
          ...span(board, startsAt, endsAt),
          ...(isDraft
            ? {}
            : { backgroundColor: palette.paper, color: palette.title }),
        }}
        className={cn(
          'absolute inset-y-1.5 flex flex-col justify-center overflow-hidden rounded-md px-2.5 transition-[translate,box-shadow] duration-200 outline-none hover:z-20 hover:-translate-y-0.5 hover:shadow-[0_0_0_2px_var(--tungsten)] focus-visible:z-20 focus-visible:ring-3 focus-visible:ring-ring',
          isDraft && 'border-2 border-dashed border-input bg-background',
          isOver && 'opacity-70',
        )}
      >
        <span className="truncate text-sm font-semibold">{movie.title}</span>
        <span className="truncate text-xs tabular-nums">
          {timeIn(timeZone, new Date(startsAt))}
          {isDraft ? ', draft' : `, ${seats.sold} sold`}
        </span>
        {!isDraft && (
          <span
            aria-hidden
            className="mt-1 h-1 overflow-hidden rounded-full bg-current/25"
          >
            <span
              className="block h-full bg-current"
              style={{ width: `${(seats.sold / capacity) * 100}%` }}
            />
          </span>
        )}
      </Link>
      {/* The room is being cleaned. */}
      <span
        aria-hidden
        style={span(board, endsAt, cleanupEndsAt)}
        className="absolute inset-y-4 rounded-r-sm bg-[repeating-linear-gradient(115deg,var(--input)_0_2px,transparent_2px_6px)] opacity-60"
      />
    </li>
  );
}

/** One screen's day. `children` is laid over it. */
export function Lane({
  label,
  showtimes,
  board,
  timeZone,
  now,
  children,
}: {
  label: string;
  showtimes: ShowtimeView[];
  board: Board;
  timeZone: string;
  now: number;
  children?: React.ReactNode;
}) {
  return (
    <div className="relative h-18 rounded-lg bg-card">
      <div aria-hidden className="absolute inset-0 flex">
        {board.hours.map((hour, index) => (
          <span
            key={hour.toISOString()}
            className={cn('flex-1', index > 0 && 'border-l')}
          />
        ))}
      </div>
      <ul aria-label={label}>
        {showtimes.map((showtime) => (
          <Showing
            key={showtime.id}
            showtime={showtime}
            board={board}
            timeZone={timeZone}
            isOver={Date.parse(showtime.endsAt) < now}
          />
        ))}
      </ul>
      {children}
    </div>
  );
}

/** The showing being planned, over the lane it would take. */
export function Plan({
  board,
  times: { startsAt, endsAt, cleanupEndsAt },
  title,
  clashes,
}: {
  board: Board;
  times: Pick<ShowtimeView, 'startsAt' | 'endsAt' | 'cleanupEndsAt'>;
  title: string;
  clashes: boolean;
}) {
  return (
    <div
      aria-hidden
      style={span(board, startsAt, cleanupEndsAt)}
      className={cn(
        'pointer-events-none absolute inset-y-0 z-20 flex items-center overflow-hidden rounded-md border-2 transition-[left,width] duration-300',
        clashes
          ? 'border-destructive bg-destructive/25'
          : 'border-tungsten bg-tungsten/25',
      )}
    >
      <span
        className="truncate rounded-sm bg-background px-2 py-1 text-sm font-semibold"
        style={{
          marginLeft: 6,
          maxWidth: `${((Date.parse(endsAt) - Date.parse(startsAt)) / (Date.parse(cleanupEndsAt) - Date.parse(startsAt))) * 100}%`,
        }}
      >
        {title}
      </span>
    </div>
  );
}
