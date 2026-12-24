import type {
  Refund,
  Reservation,
  ReservationFilters,
  ReservationStatus,
} from './types';

export const STATUS_LABELS: Record<ReservationStatus, string> = {
  confirmed: 'Confirmed',
  pending: 'Awaiting payment',
  refunded: 'Refunded',
  cancelled: 'Cancelled',
  expired: 'Expired',
};

export const REFUND_REASONS: Record<Refund['reason'], string> = {
  requested: 'Refunded by your team',
  showtime_cancelled: 'The showtime was cancelled',
  payment_conflict: 'The payment came after the seats had gone',
  duplicate_payment: 'It was paid for twice',
};

/** How reservation codes are written: eight letters and digits, none easily misread. */
const CODE = /^[2-9A-HJKMNP-TV-Z]{8}$/i;
const PHONE = /^\+?[\d\s()-]{7,}$/;

/**
 * Works out which field someone means from what they typed. The API only matches whole values.
 * Eight digits can be either, and are far more often a code.
 */
export const parseSearch = (
  text: string,
): Pick<ReservationFilters, 'code' | 'email' | 'phone'> | null => {
  const words = text.trim();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(words)) {
    return { email: words.toLowerCase() };
  }
  if (CODE.test(words)) return { code: words.toUpperCase() };
  return PHONE.test(words) ? { phone: words } : null;
};

/** Confirmed ones, and refunds the bank turned down. */
export const canRefund = ({
  status,
  refund,
}: Pick<Reservation, 'status' | 'refund'>): boolean =>
  status === 'confirmed' || refund?.status === 'failed';
