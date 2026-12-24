import type { SeatLayout, SeatType } from '@/lib/types';
import { cn } from '@/lib/utils';

/** Seat colours, shared by the previews and the editor. */
export const SEAT_FILL: Record<SeatType, string> = {
  standard: 'var(--seat)',
  vip: 'var(--tungsten)',
  couple: 'var(--velvet)',
  wheelchair: 'var(--seat-wheelchair)',
};

const WAVE_MS = 600;
/** How far down a row counts, against across, so the wave leans a little. */
const LEAN = 0.4;

/** The wait between neighbouring seats, so a wave takes as long in any size of room. */
export const waveStep = (rows: number, columns: number) =>
  WAVE_MS / (columns + rows * LEAN);

/** When the wave reaches a seat. Read by `.seat-wave` and `.seat-hop`. */
export const waveAt = (step: number, row: number, column: number) =>
  ({
    '--wave': `${Math.round((column + row * LEAN) * step)}ms`,
  }) as React.CSSProperties;

/** A small picture of a layout, with the cinema screen at the top. */
export function SeatMap<Seat extends SeatLayout['seats'][number]>({
  layout,
  isFree,
  className,
}: {
  layout: Pick<SeatLayout, 'rows' | 'columns'> & { seats: Seat[] };
  /** Given when some seats are taken: these are the free ones. */
  isFree?: (seat: Seat) => boolean;
  className?: string;
}) {
  const { rows, columns, seats } = layout;
  const step = waveStep(rows, columns);
  return (
    <svg
      viewBox={`-1 -2.5 ${columns + 2} ${rows + 3.5}`}
      aria-hidden
      className={cn('seat-wave overflow-visible', className)}
    >
      <path
        d={`M${columns * 0.12} -0.9 Q${columns / 2} -2 ${columns * 0.88} -0.9`}
        fill="none"
        stroke="var(--foreground)"
        strokeWidth={0.28}
        strokeLinecap="round"
      />
      {seats.map((seat) => {
        const { gridRow, gridColumn, type } = seat;
        const free = isFree?.(seat);
        return (
          <rect
            key={`${gridRow}:${gridColumn}`}
            className={cn(
              'seat',
              isFree && 'seat-lift',
              free === false && 'seat-taken',
            )}
            style={waveAt(step, gridRow, gridColumn)}
            x={gridColumn + 0.12}
            y={gridRow + 0.12}
            width={0.76}
            height={0.76}
            rx={type === 'wheelchair' ? 0.38 : 0.22}
            fill={SEAT_FILL[type]}
            opacity={free ? 0.28 : 1}
          />
        );
      })}
    </svg>
  );
}
