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

export interface Access {
  role: Role;
  /** Empty means every location. */
  locationIds: string[];
}

export interface Membership extends Access {
  id: string;
  name: string;
  slug: string;
  isVerified: boolean;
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
  /** Where Nimbus sends its warnings, such as a key that stopped working. */
  notificationEmail: string;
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

interface ProviderConfig {
  status: ConfigStatus;
  /** What the provider said when it turned the key down. */
  lastError: string | null;
  verifiedAt: string;
}

export interface PaymentConfig extends ProviderConfig {
  last4: string;
  /** Online payments stay closed until Paystack has reached Nimbus. */
  isWebhookVerified: boolean;
  webhookVerifiedAt: string | null;
}

export type MailProvider = 'resend' | 'brevo';

export interface MailConfig extends ProviderConfig {
  provider: MailProvider;
  fromEmail: string;
  fromName: string;
  replyTo: string | null;
}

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

export type PlanInterval = 'monthly' | 'annually';

/** What a plan includes. */
export interface Entitlements {
  'locations.max': number;
  'screens.max': number;
  'members.max': number;
  'api_keys.live.max': number;
  'webhook_endpoints.live.max': number;
  'tickets.monthly': number;
  'reports.history_days': number;
  'reports.export': boolean;
  'email.branding': boolean;
  tmdb_import: boolean;
}

export interface Plan {
  id: string;
  name: string;
  tier: 'basic' | 'pro' | 'enterprise';
  interval: PlanInterval;
  /** Minor units. Null until Nimbus has connected the plan to Paystack. */
  amount: number | null;
  currency: Currency | null;
  /** Off twelve monthly payments, for paying yearly. 1 is 100%. */
  discount: number | null;
  entitlements: Entitlements;
}

export interface Subscription {
  id: string;
  status: SubscriptionStatus;
  plan: Plan;
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  nextPaymentDate: string | null;
  /** After a failed payment, live sales stop here. */
  graceEndsAt: string | null;
  startedAt: string;
  /** Also true while a move to another plan is waiting. */
  cancelAtPeriodEnd: boolean;
  /** The plan it moves to when this period ends. */
  pendingPlanId: string | null;
  /** Its plan is retired, so it ends instead of renewing. */
  isDiscontinued: boolean;
}

export interface TicketUsage {
  used: number;
  limit: number;
  /** Past the limit, sales carry on until here. */
  hardStop: number;
  periodStart: string;
}

export interface PlanUsage {
  locations: number;
  screens: number;
  staff: { members: number; pendingInvites: number };
  liveApiKeys: number;
  liveWebhookEndpoints: number;
  /** Live tickets sold this month. */
  tickets: TicketUsage;
}

export interface BillingOverview {
  plans: Plan[];
  /** The newest one, even after it ends. */
  subscription: Subscription | null;
  entitlements: Entitlements;
  usage: PlanUsage;
  billingEmail: string | null;
}

export interface PlanChoice {
  planId: string;
  billingEmail?: string;
}

/** Paystack's page for paying. */
export interface Checkout {
  authorizationUrl: string;
  reference: string;
}

export interface Member extends Access {
  userId: string;
  email: string;
  name: string;
  joinedAt: string;
}

export interface Invitation extends Access {
  id: string;
  email: string;
  expiresAt: string;
}

export interface Team {
  members: Member[];
  /** Waiting for an answer. */
  invitations: Invitation[];
}

/** `emailSent` is false when the invitation was saved but its email didn't go out. */
export interface InvitationSent {
  invitation: Invitation;
  emailSent: boolean;
}

export const EMAIL_TYPES = ['confirmation', 'cancellation', 'refund'] as const;
export type EmailType = (typeof EMAIL_TYPES)[number];
export const EMAIL_STATUSES = ['sent', 'queued', 'failed', 'skipped'] as const;
export type EmailStatus = (typeof EMAIL_STATUSES)[number];

export type EmailFailure =
  | 'provider_auth'
  | 'provider_broken'
  | 'provider_unavailable'
  | 'invalid_recipient'
  | 'test_mode'
  | 'no_longer_relevant';

export interface EmailDelivery {
  id: string;
  reservationId: string;
  type: EmailType;
  to: string;
  status: EmailStatus;
  /** Why it failed or was skipped. */
  failureReason: EmailFailure | null;
  sentAt: string | null;
  createdAt: string;
}

export interface EmailFilters {
  status?: EmailStatus;
  type?: EmailType;
}

export interface EmailPreview {
  subject: string;
  html: string;
}

export const WEBHOOK_EVENTS = [
  'reservation.confirmed',
  'reservation.cancelled',
  'reservation.expired',
  'reservation.refunded',
  'ticket.checked_in',
] as const;
export type WebhookEvent = (typeof WEBHOOK_EVENTS)[number];

export interface WebhookEndpointInput {
  url: string;
  events: WebhookEvent[];
}

export interface WebhookEndpoint extends WebhookEndpointInput {
  id: string;
  enabled: boolean;
  createdAt: string;
}

/** The signing secret is only ever returned once, when it is made. */
export type EndpointWithSecret = WebhookEndpoint & { secret: string };

export const DELIVERY_STATUSES = ['success', 'pending', 'failed'] as const;
export type DeliveryStatus = (typeof DELIVERY_STATUSES)[number];

export interface WebhookDelivery {
  id: string;
  endpointId: string;
  event: WebhookEvent;
  status: DeliveryStatus;
  attempts: number;
  /** Null when the site couldn't be reached at all. */
  responseCode: number | null;
  lastError: string | null;
  payload: unknown;
  createdAt: string;
}

export interface WebhookFilters {
  endpointId?: string;
  event?: WebhookEvent;
  status?: DeliveryStatus;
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

export const CONCESSION_CATEGORIES = [
  'popcorn',
  'drinks',
  'snacks',
  'combos',
] as const;
export type ConcessionCategory = (typeof CONCESSION_CATEGORIES)[number];

/** Something on a location's menu. Each mode has its own. */
export interface ConcessionItem {
  id: string;
  locationId: string;
  name: string;
  description: string | null;
  category: ConcessionCategory;
  price: number;
  currency: Currency;
  imageUrl: string | null;
  /** Null when the cinema doesn't count it. */
  stockCount: number | null;
  /** Switched off by hand. */
  isSoldOut: boolean;
  /** Not switched off, and not counted down to zero. */
  available: boolean;
}

export interface ConcessionInput {
  name: string;
  description: string | null;
  category: ConcessionCategory;
  price: number;
}

export interface StockInput {
  stockCount?: number | null;
  /** The count being replaced. It's refused if a sale has changed it since. */
  previousStockCount?: number | null;
  isSoldOut?: boolean;
}

export interface ConcessionLine {
  itemId: string;
  quantity: number;
}

/** As it was sold. `price` is for one. */
export interface SoldConcession {
  /** Null once the item is off the menu. */
  itemId: string | null;
  name: string;
  price: number;
  quantity: number;
}

/** The snacks in a reservation, already part of its total. */
export interface ReservedConcessions {
  id: string;
  items: SoldConcession[];
  total: number;
  collectedAt: string | null;
}

/** Snacks sold at the counter without a ticket. */
export interface CounterSale {
  id: string;
  livemode: boolean;
  locationId: string;
  code: string;
  items: SoldConcession[];
  total: number;
  currency: Currency;
  method: 'cash' | 'pos';
  createdAt: string;
  collectedAt: string;
  refundedAt: string | null;
  refund: Refund | null;
}

export interface CounterSaleInput {
  locationId: string;
  items: ConcessionLine[];
  method: CounterSale['method'];
}

export interface Reservation extends ReservationBase {
  /** Empty once the seats are back on sale. */
  seats: ShowtimeSeat[];
  /** Issued on payment and kept after a refund. */
  tickets: Ticket[];
  concessions: ReservedConcessions | null;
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
  concessions?: ConcessionLine[];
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

export interface Timings {
  adsMinutes: number;
  cleanupMinutes: number;
}

export const SOCIALS = ['instagram', 'facebook', 'tiktok', 'twitter'] as const;
export type Social = (typeof SOCIALS)[number];
export type SocialLinks = Record<Social, string | null>;

export interface OrganizationSettings extends Timings, SocialLinks {
  /** How long an online booking keeps its seats while the customer pays. */
  holdMinutes: number;
  sendTestEmailsToMe: boolean;
  companyLogo: string | null;
  emailHeaderImage: string | null;
}

export type BrandImage = 'logo' | 'image';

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

export interface ConcessionFigures {
  /** Refunded ones aren't counted. */
  orders: number;
  revenue: number;
  refunds: number;
  netRevenue: number;
}

/** Money is in minor units, and for tickets only. Snacks have their own figures. */
interface Sales {
  reservations: number;
  /** Refunded ones aren't counted. */
  ticketsSold: number;
  /** Everything paid, including what was later refunded. */
  revenue: number;
  refunds: number;
  netRevenue: number;
  concessions: ConcessionFigures;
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

/** Someone who runs Nimbus itself, signed in at /platform. */
export interface PlatformSession {
  id: string;
  email: string;
  isSuperAdmin: boolean;
  sessionExpiresAt: string;
}

export interface PlatformAdmin {
  id: string;
  email: string;
  isSuperAdmin: boolean;
  isBlocked: boolean;
  blockedAt: string | null;
  /** Null once they join, and for blocked strangers. */
  inviteExpiresAt: string | null;
  joinedAt: string | null;
  lastSignInAt: string | null;
  createdAt: string;
}

export interface PlatformLog {
  id: string;
  action:
    | 'admin.invited'
    | 'admin.joined'
    | 'admin.removed'
    | 'admin.blocked'
    | 'admin.unblocked'
    | 'plan.added'
    | 'plan.code_changed'
    | 'plan.discount_changed'
    | 'plan.limits_changed'
    | 'plan.shown'
    | 'plan.hidden'
    | 'plan.retired'
    | 'plan.restored'
    | 'cinema.limits_changed'
    | 'cinema.payment_deadline_extended'
    | 'payment.matched'
    | 'payment.retried'
    | 'payment.ignored';
  /** Null when Nimbus did it by itself. */
  actorEmail: string | null;
  /** An admin's or customer's email, or a plan's or cinema's name. */
  target: string;
  /** Old and new values, for changes that fit on one line, or the reason given. */
  details: {
    from?: string | number | null;
    to?: string | number | null;
    reason?: string;
  } | null;
  createdAt: string;
}

/** Everything a plan sets, including what cinemas aren't shown. */
export interface PlanEntitlements extends Entitlements {
  'api.rate_limit_per_sec': number;
  'activity_logs.retention_days': number;
  'tickets.hard_stop_pct': number;
}

export type PlanStatus = 'on_sale' | 'hidden' | 'retired';

/** Enough to tell one cinema from another. */
export interface PlatformCinema {
  id: string;
  name: string;
  slug: string;
}

/** A limit set for one cinema, in place of its plan's. */
export interface CustomLimit {
  key: keyof PlanEntitlements;
  value: number | boolean;
  reason: string;
  /** An admin's email. */
  setBy: string;
  updatedAt: string;
}

export interface PlatformCinemaSummary extends PlatformCinema {
  subscription: Subscription | null;
  tickets: TicketUsage;
}

export interface PlatformCinemaView extends PlatformCinema {
  billingEmail: string | null;
  subscription: Subscription | null;
  usage: PlanUsage;
  /** What its plan includes, or Basic without one. */
  planLimits: PlanEntitlements;
  customLimits: CustomLimit[];
}

/** A message from Paystack about a subscription that Nimbus couldn't use. */
export interface PlatformPayment {
  id: string;
  /** Paystack's name for it, such as "charge.success". */
  eventType: string;
  planCode: string | null;
  subscriptionCode: string | null;
  /** Null when it has no cinema, or the reason is only in the API's output. */
  error: string | null;
  createdAt: string;
  /** Null when Nimbus couldn't tell whose it is. */
  cinema: PlatformCinema | null;
  /** Null when no plan in Nimbus has the code. */
  planName: string | null;
  customerEmail: string | null;
  amount: number | null;
  currency: Currency | null;
  reference: string | null;
}

export interface PlatformPlan extends Plan {
  entitlements: PlanEntitlements;
  /** Null until someone adds it. */
  planCode: string | null;
  status: PlanStatus;
  /** The one an Enterprise plan is for. Null on every other tier. */
  cinema: PlatformCinema | null;
  /** Cinemas on it or moving to it. With any, its code and limits are locked. */
  subscribers: number;
  /** When its price was last copied from Paystack. */
  syncedAt: string | null;
}

/** What Paystack has for a code. */
export type PaystackPlan = Pick<Plan, 'name' | 'interval'> & {
  planCode: string;
  amount: number;
  currency: Currency;
};

export interface NewPlan {
  planCode: string;
  tier: Plan['tier'];
  /** Enterprise plans only: the cinema it's for. */
  organizationId?: string;
  entitlements: PlanEntitlements;
  discount?: number | null;
}

export type PlanChanges = Partial<
  Pick<PlatformPlan, 'entitlements' | 'discount' | 'status'>
> & { planCode?: string };
