import type { SeatType } from '@/lib/types';

const SEAT_FILL: Record<SeatType, string> = {
  standard: 'var(--seat)',
  vip: 'var(--tungsten)',
  couple: 'var(--velvet)',
  wheelchair: 'var(--seat-wheelchair)',
};

export const SEAT_NAMES: Record<SeatType, string> = {
  standard: 'Standard',
  vip: 'VIP',
  couple: 'Couple',
  wheelchair: 'Wheelchair space',
};

/** A seat from above, as in the dashboard. Each type has its own shape, so colour isn't the only difference. */
export function SeatShape({ type }: { type: SeatType }) {
  const fill = SEAT_FILL[type];
  if (type === 'wheelchair') {
    return (
      <>
        <circle cx={0.5} cy={0.5} r={0.4} fill={fill} />
        <circle
          cx={0.5}
          cy={0.55}
          r={0.17}
          fill="none"
          stroke="var(--card)"
          strokeWidth={0.07}
        />
        <circle cx={0.5} cy={0.27} r={0.06} fill="var(--card)" />
      </>
    );
  }
  return (
    <>
      <rect
        x={type === 'couple' ? 0.02 : 0.1}
        y={0.1}
        width={type === 'couple' ? 0.96 : 0.8}
        height={0.8}
        rx={0.22}
        fill={fill}
      />
      {/* The back of the seat, on the side away from the screen. */}
      <path
        d="M0.24 0.72 H0.76"
        stroke="var(--card)"
        strokeWidth={0.07}
        strokeLinecap="round"
      />
      {type === 'vip' && (
        <path
          d="M0.5 0.2 L0.57 0.36 L0.74 0.37 L0.61 0.48 L0.65 0.64 L0.5 0.55 L0.35 0.64 L0.39 0.48 L0.26 0.37 L0.43 0.36 Z"
          fill="#0d2b2f"
        />
      )}
      {type === 'couple' && (
        <path
          d="M0.5 0.58 L0.33 0.42 A0.1 0.1 0 0 1 0.5 0.3 A0.1 0.1 0 0 1 0.67 0.42 Z"
          fill="#ffffff"
        />
      )}
    </>
  );
}
