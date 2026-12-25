import { cn } from '@/lib/utils';
import { Seat } from './seat';

const TURN_MS = 90;
const ALL_TURNS_MS = 1700;

/** Seats that come up one at a time, left to right. */
export function SeatRow({
  seats,
  className,
  seatClassName,
}: {
  seats: { id: string | number; taken: boolean; className?: string }[];
  className?: string;
  seatClassName?: string;
}) {
  const turn = Math.min(TURN_MS, ALL_TURNS_MS / seats.length);

  return (
    <div aria-hidden className={cn('-ml-1 flex flex-wrap', className)}>
      {seats.map(({ id, taken, className }, index) => (
        <span
          key={id}
          className="seat-up"
          style={{ animationDelay: `${index * turn}ms` }}
        >
          <Seat taken={taken} className={cn(seatClassName, className)} />
        </span>
      ))}
    </div>
  );
}
