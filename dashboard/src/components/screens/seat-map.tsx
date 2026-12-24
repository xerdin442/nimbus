import type { SeatLayout, SeatType } from '@/lib/types';

/** Seat colours, shared by the previews and the editor. */
export const SEAT_FILL: Record<SeatType, string> = {
  standard: 'var(--seat)',
  vip: 'var(--tungsten)',
  couple: 'var(--velvet)',
  wheelchair: 'var(--seat-wheelchair)',
};

/** A small picture of a layout, with the cinema screen at the top. */
export function SeatMap<Seat extends SeatLayout['seats'][number]>({
  layout,
  isFaded,
  className,
}: {
  layout: Pick<SeatLayout, 'rows' | 'columns'> & { seats: Seat[] };
  isFaded?: (seat: Seat) => boolean;
  className?: string;
}) {
  const { rows, columns, seats } = layout;
  return (
    <svg
      viewBox={`-1 -2.5 ${columns + 2} ${rows + 3.5}`}
      aria-hidden
      className={className}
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
        return (
          <rect
            key={`${gridRow}:${gridColumn}`}
            x={gridColumn + 0.12}
            y={gridRow + 0.12}
            width={0.76}
            height={0.76}
            rx={type === 'wheelchair' ? 0.38 : 0.22}
            fill={SEAT_FILL[type]}
            opacity={isFaded?.(seat) ? 0.28 : 1}
          />
        );
      })}
    </svg>
  );
}
