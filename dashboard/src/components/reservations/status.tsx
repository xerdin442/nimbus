import { StatusDot, type Tone } from '@/components/shared/status-dot';
import { STATUS_LABELS } from '@/lib/reservations';
import type { ReservationStatus } from '@/lib/types';

const TONES: Record<ReservationStatus, Tone> = {
  confirmed: 'good',
  pending: 'waiting',
  refunded: 'bad',
  cancelled: 'over',
  expired: 'over',
};

export function Status({ status }: { status: ReservationStatus }) {
  return <StatusDot tone={TONES[status]} label={STATUS_LABELS[status]} />;
}
