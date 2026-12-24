import { memo } from 'react';
import { cn } from '@/lib/utils';

const WIDTH = 1440;
const HEIGHT = 400;
const CENTER = WIDTH / 2;

/** Row by row from the screen back to the viewer, who sits behind the last one. */
const ROWS = [
  { y: 26, size: 34 },
  { y: 62, size: 44 },
  { y: 110, size: 58 },
  { y: 174, size: 76 },
  { y: 262, size: 102 },
];

interface SeatSpot {
  x: number;
  y: number;
  size: number;
  /** How much of the screen's light reaches it, 0 to 1. */
  light: number;
  /** Order in which the audience sits down. */
  order: number;
}

/** The same shuffle on the server and in the browser, so hydration matches. */
const shuffleRank = (index: number) => (index * 7919 + 131) % 1009;

const spots: SeatSpot[] = ROWS.flatMap(({ y, size }, row) => {
  const pitch = size * 1.16;
  const count = Math.ceil(WIDTH / pitch / 2) * 2 + (row % 2);
  return Array.from({ length: count }, (_, i) => {
    const x = CENTER + (i - (count - 1) / 2) * pitch;
    const offset = (x - CENTER) / CENTER;
    return {
      x: Math.round(x * 10) / 10,
      // Rows curve around the screen.
      y: Math.round((y - offset * offset * size * 0.55) * 10) / 10,
      size,
      light:
        Math.round(
          Math.max(0, 1 - Math.abs(offset) * 0.75) * (1 - row * 0.15) * 100,
        ) / 100,
      order: 0,
    };
  });
});
spots
  .map((_, index) => index)
  .sort((a, b) => shuffleRank(a) - shuffleRank(b))
  .forEach((spot, order) => {
    spots[spot].order = order;
  });

const mix = (lit: string, dark: string, light: number) =>
  `color-mix(in oklab, ${lit} ${Math.round(light * 100)}%, ${dark})`;

/**
 * The house, seen from the back row and lit by the screen. `filled` (0 to 1) is how much of the
 * audience has sat down.
 */
export const Auditorium = memo(function Auditorium({
  filled,
  className,
}: {
  filled: number;
  className?: string;
}) {
  const seated = Math.round(filled * spots.length * 0.72);

  return (
    <svg
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      preserveAspectRatio="xMidYMax slice"
      aria-hidden
      className={cn('pointer-events-none select-none', className)}
    >
      {spots.map(({ x, y, size, light, order }, index) => {
        const isSeated = order < seated;
        return (
          <g key={index} transform={`translate(${x} ${y})`}>
            <g
              style={{
                transform: isSeated ? 'none' : `translateY(${size * 0.95}px)`,
                opacity: isSeated ? 1 : 0,
                transition:
                  'opacity 200ms, transform 700ms cubic-bezier(0.3, 1.3, 0.5, 1)',
                transitionDelay: `${(order % 24) * 28}ms`,
              }}
            >
              <path
                d={`M${-size * 0.4} ${size * 0.6} v${-size * 0.2} q0 ${-size * 0.22} ${size * 0.26} ${-size * 0.24} h${size * 0.28} q${size * 0.26} ${size * 0.02} ${size * 0.26} ${size * 0.24} v${size * 0.2} z`}
                fill={mix('#2b666b', '#061a1d', light)}
              />
              <path
                d={`M${-size * 0.21} ${size * 0.14} v${-size * 0.24} a${size * 0.21} ${size * 0.23} 0 0 1 ${size * 0.42} 0 v${size * 0.24} z`}
                fill={mix('#357279', '#061a1d', light)}
                stroke={mix('#cfe6dc', '#0a2428', light * 0.7)}
                strokeWidth={size * 0.02}
              />
            </g>
            <path
              d={`M${-size / 2} ${size * 1.3} V${size * 0.42} q0 ${-size * 0.3} ${size * 0.3} ${-size * 0.3} h${size * 0.4} q${size * 0.3} 0 ${size * 0.3} ${size * 0.3} V${size * 1.3} z`}
              fill={mix('#8c2b4a', '#1c1520', light * 0.85)}
              stroke={mix('#f0a9b9', '#2b1a26', light * 0.7)}
              strokeWidth={size * 0.022}
            />
          </g>
        );
      })}
    </svg>
  );
});
