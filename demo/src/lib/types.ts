/** What the Nimbus API answers with, less what the storefront doesn't use. */

export type SeatType = 'standard' | 'vip' | 'couple' | 'wheelchair';

export interface Location {
  id: string;
  name: string;
  address: string;
  city: string;
  timezone: string;
}

export interface Movie {
  id: string;
  title: string;
  synopsis: string | null;
  runtimeMinutes: number;
  rating: string | null;
  genres: string[];
  posterUrl: string | null;
  /** The height on the poster that the seat page's screen centres on, from 0 to 1. Nimbus doesn't send it. */
  posterFocus?: number;
}

export interface Showtime {
  id: string;
  locationId: string;
  startsAt: string;
  /** Lowest unit of the currency. */
  prices: Partial<Record<SeatType, number>>;
  currency: string;
  movie: Pick<
    Movie,
    'id' | 'title' | 'runtimeMinutes' | 'rating' | 'posterUrl' | 'posterFocus'
  >;
  screen: { id: string; name: string; format: string | null };
  seats: { available: number; held: number; sold: number };
}

export interface Seat {
  id: string;
  gridRow: number;
  gridColumn: number;
  rowLabel: string;
  number: number;
  type: SeatType;
  price: number;
  available: boolean;
}

export interface SeatMap {
  showtimeId: string;
  rows: number;
  columns: number;
  currency: string;
  seats: Seat[];
}

export interface Ticket {
  id: string;
  /** Typed in at the door when the QR code can't be scanned. */
  code: string;
  /** What the ticket's QR code says. */
  qrToken: string;
  seat: Pick<Seat, 'rowLabel' | 'number' | 'type'>;
}

export type ReservationStatus =
  'pending' | 'confirmed' | 'expired' | 'cancelled' | 'refunded';

export interface Reservation {
  id: string;
  showtimeId: string;
  status: ReservationStatus;
  customerName: string | null;
  customerEmail: string | null;
  total: number;
  currency: string;
  /** When a pending reservation lets its seats go. */
  expiresAt: string | null;
  seats: Omit<Seat, 'available'>[];
  /** Issued on payment. */
  tickets: Ticket[];
}

export interface ReservationInput {
  showtimeId: string;
  seatIds: string[];
  customer: { name: string; email: string };
}
