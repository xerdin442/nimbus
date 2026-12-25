import type { Reservation } from './types';

/** Anyone with a booking's link can open it, so it says only what its page shows. */
export const publicReservation = ({
  id,
  showtimeId,
  status,
  customerName,
  customerEmail,
  total,
  currency,
  expiresAt,
  seats,
  tickets,
}: Reservation): Reservation => ({
  id,
  showtimeId,
  status,
  customerName,
  customerEmail,
  total,
  currency,
  expiresAt,
  seats,
  tickets,
});
