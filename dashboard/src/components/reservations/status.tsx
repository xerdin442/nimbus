import { STATUS_LABELS } from '@/lib/reservations';
import type { ReservationStatus } from '@/lib/types';
import { cn } from '@/lib/utils';

const DOTS: Record<ReservationStatus, string> = {
  confirmed: 'bg-(--seat)',
  pending: 'bg-tungsten',
  refunded: 'bg-velvet',
  cancelled: 'border border-current',
  expired: 'border border-current',
};

export function Status({ status }: { status: ReservationStatus }) {
  return (
    <span className="inline-flex items-center gap-2 text-sm font-semibold whitespace-nowrap">
      <span
        aria-hidden
        className={cn('size-2 shrink-0 rounded-full', DOTS[status])}
      />
      {STATUS_LABELS[status]}
    </span>
  );
}
