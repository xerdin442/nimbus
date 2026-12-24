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

export interface ShowtimeSeats {
  rows: number;
  columns: number;
  seats: (SeatLayout['seats'][number] & {
    id: string;
    price: number;
    available: boolean;
  })[];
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
