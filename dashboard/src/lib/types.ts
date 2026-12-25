export type Mode = 'test' | 'live';
export type Role = 'owner' | 'manager' | 'staff';
export type ConfigStatus = 'verified' | 'broken';

export const CURRENCIES = ['NGN', 'GHS', 'ZAR', 'KES', 'USD'] as const;
export type Currency = (typeof CURRENCIES)[number];

export interface User {
  id: string;
  email: string;
  name: string;
  emailVerifiedAt: string | null;
}

export interface Membership {
  id: string;
  name: string;
  slug: string;
  isVerified: boolean;
  role: Role;
  /** Empty means every location. */
  locationIds: string[];
}

export interface Session {
  user: User;
  organization: Membership | null;
}

export interface AccessToken {
  accessToken: string;
  expiresIn: number;
}

export interface Organization {
  id: string;
  name: string;
  country: string;
  currency: Currency;
  verification: {
    isVerified: boolean;
    verifiedAt: string | null;
    paymentConfig: { test: ConfigStatus | null; live: ConfigStatus | null };
    mailConfig: ConfigStatus | null;
  };
}

export type ApiKeyType = 'publishable' | 'secret';

export interface ApiKey {
  id: string;
  type: ApiKeyType;
  livemode: boolean;
  prefix: string;
  last4: string;
  revokedAt: string | null;
  createdAt: string;
}

/** The full key is only ever returned once, when it is created. */
export type CreatedApiKey = ApiKey & { key: string };

export type MailProvider = 'resend' | 'brevo';

export interface MailConfigInput {
  provider: MailProvider;
  apiKey: string;
  fromEmail: string;
  fromName: string;
  replyTo?: string;
}

export interface DeviceSession {
  id: string;
  userAgent: string | null;
  ipAddress: string | null;
  lastUsedAt: string;
  createdAt: string;
  current: boolean;
}

export interface SignupInput {
  name: string;
  email: string;
  password: string;
  organization: { name: string; country: string; currency: Currency };
}

export type SubscriptionStatus =
  'active' | 'past_due' | 'suspended' | 'cancelled';

export interface BillingOverview {
  subscription: { status: SubscriptionStatus } | null;
}

/** One page of a longer list. */
export interface Page<T> {
  data: T[];
  meta: { total: number; page: number; hasNextPage: boolean };
}

export interface Movie {
  id: string;
  title: string;
  synopsis: string | null;
  runtimeMinutes: number;
  rating: string | null;
  language: string | null;
  genres: string[];
  posterUrl: string | null;
  trailerUrl: string | null;
  /** Set when it was imported from TMDB. */
  tmdbId: number | null;
  archivedAt: string | null;
}

export type MovieInput = Omit<Movie, 'id' | 'tmdbId' | 'archivedAt'>;

export type ShowtimeStatus = 'draft' | 'published' | 'cancelled';
/** Minor units, for each seat type the layout uses. */
export type SeatPrices = Partial<Record<SeatType, number>>;

export interface Showtime {
  id: string;
  locationId: string;
  screenId: string;
  movieId: string;
  startsAt: string;
  /** After the ads and the movie. */
  endsAt: string;
  /** When the screen is free again. */
  cleanupEndsAt: string;
  status: ShowtimeStatus;
  prices: SeatPrices;
}

/** Counts are all zero until it is published. */
export interface ShowtimeView extends Showtime {
  currency: Currency;
  movie: Pick<
    Movie,
    'id' | 'title' | 'runtimeMinutes' | 'rating' | 'posterUrl'
  >;
  screen: Pick<CinemaScreen, 'id' | 'name' | 'format'>;
  seats: { available: number; held: number; sold: number };
}

export interface ShowtimeInput {
  screenId: string;
  movieId: string;
  startsAt: string;
  prices: SeatPrices;
}

export type ReservationStatus =
  'pending' | 'confirmed' | 'expired' | 'cancelled' | 'refunded';

export interface Refund {
  id: string;
  status: 'pending' | 'processing' | 'needs_attention' | 'processed' | 'failed';
  /** Only `requested` was made by staff. */
  reason:
    | 'requested'
    | 'showtime_cancelled'
    | 'payment_conflict'
    | 'duplicate_payment';
  amount: number;
  currency: Currency;
  createdAt: string;
  updatedAt: string;
}

interface ReservationBase {
  id: string;
  code: string;
  showtimeId: string;
  livemode: boolean;
  status: ReservationStatus;
  /** `api` is the cinema's own site, paid online; `box_office` is the counter. */
  channel: 'api' | 'box_office';
  customerName: string | null;
  customerEmail: string | null;
  customerPhone: string | null;
  total: number;
  currency: Currency;
  createdAt: string;
  /** When an unpaid hold lets its seats go. */
  expiresAt: string | null;
  confirmedAt: string | null;
  cancelledAt: string | null;
  expiredAt: string | null;
  refundedAt: string | null;
}

export type ShowtimeSeat = SeatLayout['seats'][number] & {
  id: string;
  price: number;
};

export interface Ticket {
  id: string;
  /** Typed in at the door when the QR code can't be scanned. */
  code: string;
  /** What the ticket's QR code says. */
  qrToken: string;
  checkedInAt: string | null;
  showtimeSeatId: string;
  seat: Pick<ShowtimeSeat, 'rowLabel' | 'number' | 'type'>;
}

export interface Reservation extends ReservationBase {
  /** Empty once the seats are back on sale. */
  seats: ShowtimeSeat[];
  /** Issued on payment and kept after a refund. */
  tickets: Ticket[];
  refund: Refund | null;
}

export interface ReservationSummary extends ReservationBase {
  showtime: Pick<Showtime, 'id' | 'startsAt' | 'locationId'>;
  movieTitle: string;
}

/** A sale at the counter. `pos` is the card machine. */
export interface SaleInput {
  showtimeId: string;
  seatIds: string[];
  method: 'cash' | 'pos';
  customer?: { name?: string; email?: string; phone?: string };
}

export type ScanResult =
  | 'valid'
  | 'already_used'
  | 'wrong_location'
  | 'too_early'
  | 'not_today'
  | 'showtime_ended'
  | 'void'
  | 'wrong_mode'
  | 'invalid';

/** A ticket at the door: the `token` from its QR code, or its `code` typed in. */
export interface ScanInput {
  locationId: string;
  token?: string;
  code?: string;
}

export interface ScannedTicket extends Pick<
  Ticket,
  'id' | 'code' | 'seat' | 'checkedInAt'
> {
  reservationCode: string;
  customerName: string | null;
  movieTitle: string;
  screenName: string;
  startsAt: string;
}

/** `ticket` is missing for `wrong_mode` and `invalid`. */
export interface ScanOutcome {
  result: ScanResult;
  ticket?: ScannedTicket;
}

export interface ReservationFilters {
  code?: string;
  email?: string;
  phone?: string;
  showtimeId?: string;
  status?: ReservationStatus;
}

export interface ShowtimeSeats {
  rows: number;
  columns: number;
  seats: (ShowtimeSeat & { available: boolean })[];
}

export interface OrganizationSettings {
  adsMinutes: number;
  cleanupMinutes: number;
}

export interface TmdbResult {
  tmdbId: number;
  title: string;
  releaseDate: string | null;
  overview: string | null;
  posterUrl: string | null;
}

export interface Location {
  id: string;
  name: string;
  address: string;
  city: string;
  timezone: string;
  phone: string | null;
  archivedAt: string | null;
}

export type LocationInput = Pick<
  Location,
  'name' | 'address' | 'city' | 'timezone'
> & { phone?: string };

export interface CinemaScreen {
  id: string;
  locationId: string;
  name: string;
  format: string | null;
  archivedAt: string | null;
}

export interface ScreenInput {
  name: string;
  format?: string;
}

export const SEAT_TYPES = ['standard', 'vip', 'couple', 'wheelchair'] as const;
export type SeatType = (typeof SEAT_TYPES)[number];

export interface SeatLayout {
  id: string;
  version: number;
  rows: number;
  columns: number;
  capacity: number;
  seats: {
    gridRow: number;
    gridColumn: number;
    rowLabel: string;
    number: number;
    type: SeatType;
  }[];
}

export interface SeatLayoutInput {
  rows: number;
  columns: number;
  seats: { row: number; column: number; type: SeatType }[];
  skipRowLetters: string[];
}

/** Days run from midnight to midnight where the cinema is. Both ends are included. */
export interface DateRange {
  startDate: string;
  endDate: string;
}

export interface ReportQuery extends DateRange {
  locationId: string;
}

/** Money is in minor units. */
interface Sales {
  reservations: number;
  /** Refunded ones aren't counted. */
  ticketsSold: number;
  /** Everything paid, including what was later refunded. */
  revenue: number;
  refunds: number;
  netRevenue: number;
}

export type ReportDay = Sales & { date: string };

export interface TopMovie {
  movieId: string;
  title: string;
  posterUrl: string | null;
  ticketsSold: number;
  revenue: number;
  netRevenue: number;
}

export interface ReportSummary {
  totals: Sales & {
    seatsSold: number;
    capacity: number;
    occupancyPct: number;
    currency: Currency;
  };
  /** Only days with showings, earliest first. */
  byDay: ReportDay[];
  /** Up to ten, the best earners first. */
  topMovies: TopMovie[];
}

export type ReportShowtime = Sales & {
  showtimeId: string;
  startsAt: string;
  movieId: string;
  movieTitle: string;
  posterUrl: string | null;
  screenName: string;
  status: 'published' | 'cancelled';
  capacity: number;
  seatsSold: number;
  occupancyPct: number;
};
