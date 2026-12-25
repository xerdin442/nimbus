import { timeIn } from '@/lib/time-zones';
import type { Timings } from '@/lib/types';
import { cn } from '@/lib/utils';

const FILM_MINUTES = 120;
const STARTS = Date.UTC(2026, 0, 1, 19);

const clock = (minutes: number) =>
  timeIn('UTC', new Date(STARTS + minutes * 60_000));

/** What one screen does from the start of a showing until it's free, drawn to scale. */
export function TurnaroundStrip({ adsMinutes, cleanupMinutes }: Timings) {
  const filmEnds = adsMinutes + FILM_MINUTES;
  const parts = [
    { label: 'Ads', from: 0, length: adsMinutes, look: 'clapper' },
    {
      label: 'A two-hour film',
      from: adsMinutes,
      length: FILM_MINUTES,
      look: 'bg-card',
    },
    {
      label: 'Cleaning',
      from: filmEnds,
      length: cleanupMinutes,
      look: 'bg-(--seat)',
    },
  ].filter(({ length }) => length > 0);

  return (
    <figure className="grid gap-4">
      <div aria-hidden className="flex h-14 gap-0.5 overflow-hidden rounded-lg">
        {parts.map(({ label, length, look }) => (
          <span
            key={label}
            className={cn(
              'basis-0 transition-[flex-grow] duration-500 ease-out',
              look,
            )}
            style={{ flexGrow: length }}
          />
        ))}
      </div>
      <figcaption>
        <ol className="flex flex-wrap gap-x-8 gap-y-2">
          {parts.map(({ label, from, look }) => (
            <li key={label} className="flex items-center gap-2 text-sm">
              <span
                aria-hidden
                className={cn('size-3 shrink-0 rounded-[3px]', look)}
              />
              <strong className="tabular-nums">{clock(from)}</strong> {label}
            </li>
          ))}
          <li className="flex items-center gap-2 text-sm">
            <span
              aria-hidden
              className="size-3 shrink-0 rounded-[3px] border border-input"
            />
            <strong className="tabular-nums">
              {clock(filmEnds + cleanupMinutes)}
            </strong>{' '}
            Next showing can start
          </li>
        </ol>
      </figcaption>
    </figure>
  );
}
