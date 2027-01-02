import type { Request } from 'express';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type * as schema from '@src/db/schema';
import { organizations } from '@src/db/schema/organizations';
import type {
  ActivityLog,
  ApiKey,
  ApiKeyType,
  ConcessionItem,
  ConcessionOrder,
  ConcessionOrderItem,
  ConfigStatus,
  EmailDelivery,
  EntitlementOverride,
  Invitation,
  MailConfig,
  Movie,
  Organization,
  OrgSettings,
  PaymentConfig,
  PaymentMethod,
  Plan,
  BillingEvent,
  PlatformAdmin,
  Refund,
  RefundReason,
  Reservation,
  Role,
  Screen,
  SeatLayout,
  SeatType,
  Session,
  Showtime,
  ShowtimeStatus,
  Subscription,
  Ticket,
  User,
  WebhookDelivery,
  WebhookEndpoint,
} from '@src/db/schema/types';
import type {
  BASIC_ENTITLEMENTS,
  TEST_MODE_LIMITS,
} from '@src/entitlements/entitlements.constants';

export type Database = NodePgDatabase<typeof schema>;
export type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];

/** Currencies Paystack settles in. */
export const SUPPORTED_CURRENCIES = [
  'NGN',
  'GHS',
  'ZAR',
  'KES',
  'USD',
] as const;

export type Currency = (typeof SUPPORTED_CURRENCIES)[number];

/** A staff action to log. `userId` is required here: automatic actions aren't activity. */
export type ActivityEntry = Pick<ActivityLog, 'action' | 'entity'> & {
  userId: string;
  entityId?: string;
  locationId?: string;
  metadata?: Record<string, unknown>;
};

export type ActivityView = Omit<
  ActivityLog,
  'organizationId' | 'livemode' | 'userId'
> & {
  user: Pick<User, 'id' | 'name' | 'email'> | null;
};

export interface PaginatedResult<T> {
  data: T[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPrevPage: boolean;
  };
}

export interface ErrorResponse {
  error: {
    code: string;
    message: string;
    details?: Record<string, unknown>;
  };
}

export interface TenantContext {
  orgId: string;
  livemode: boolean;
}

export interface JwtPayload {
  sub: string;
  /** Session id: which login/device this access token belongs to. */
  sid: string;
}

export interface AuthenticatedUser {
  id: string;
  sessionId: string;
}

export interface MembershipContext {
  orgId: string;
  role: Role;
  /** Empty = all locations. Always empty for owners. */
  locationIds: string[];
  isVerified: boolean;
}

export interface AuthenticatedRequest extends Request {
  user: AuthenticatedUser;
  membership?: MembershipContext;
}

export interface DashboardRequest extends AuthenticatedRequest {
  membership: MembershipContext;
  livemode: boolean;
}

/** Someone who runs Nimbus itself, signed in at /platform. */
export type PlatformAdminContext = Pick<
  PlatformAdmin,
  'id' | 'email' | 'isSuperAdmin'
> & { sessionExpiresAt: Date };

export interface PlatformRequest extends Request {
  platformAdmin: PlatformAdminContext;
}

export interface ApiKeyContext {
  id: string;
  orgId: string;
  livemode: boolean;
  type: ApiKeyType;
}

export interface ApiKeyRequest extends Request {
  apiKey: ApiKeyContext;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

/** What the response body carries: the refresh token travels in an httpOnly cookie instead. */
export type AccessToken = Omit<AuthTokens, 'refreshToken'>;

export interface ClientInfo {
  userAgent?: string;
  ipAddress?: string;
}

export type SessionView = Omit<Session, 'userId' | 'revokedAt'> & {
  current: boolean;
};

export interface VerificationChecklist {
  isVerified: boolean;
  verifiedAt: Date | null;
  paymentConfig: { test: ConfigStatus | null; live: ConfigStatus | null };
  mailConfig: ConfigStatus | null;
}

export const INVITABLE_ROLES = ['manager', 'staff'] as const;
export type InvitableRole = (typeof INVITABLE_ROLES)[number];

export type InvitationView = Omit<Invitation, 'tokenHash'>;

export interface MemberScope {
  role: Role;
  locationIds: string[];
}

export type OrgContact = Pick<
  Organization,
  'id' | 'name' | 'billingEmail' | 'notificationEmail'
>;

export type ApiKeyView = Omit<ApiKey, 'keyHash' | 'organizationId'>;

export type WebhookEndpointView = Omit<
  WebhookEndpoint,
  'secret' | 'organizationId'
>;
/** Returned once on create/rotate; the secret is stored encrypted and never sent again. */
export type WebhookEndpointWithSecret = WebhookEndpointView & {
  secret: string;
};

export type WebhookDeliveryView = Pick<
  WebhookDelivery,
  | 'id'
  | 'endpointId'
  | 'event'
  | 'status'
  | 'attempts'
  | 'responseCode'
  | 'lastError'
  | 'payload'
  | 'deliveredAt'
  | 'createdAt'
>;

export type EmailDeliveryView = Omit<EmailDelivery, 'organizationId'>;

export type PaymentConfigView = Omit<
  PaymentConfig,
  'encryptedSecret' | 'organizationId'
>;

export type MailConfigView = Omit<
  MailConfig,
  'encryptedApiKey' | 'organizationId'
>;

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

export interface SeatCellInput {
  row: number;
  column: number;
  type?: SeatType;
}

export interface LabeledSeat {
  gridRow: number;
  gridColumn: number;
  rowLabel: string;
  number: number;
  type: SeatType;
}

export type LayoutView = SeatLayout & {
  capacity: number;
  seats: LabeledSeat[];
};

export type Entitlements = {
  -readonly [
    K in keyof typeof BASIC_ENTITLEMENTS
  ]: (typeof BASIC_ENTITLEMENTS)[K] extends boolean ? boolean : number;
};

export type EntitlementKey = keyof Entitlements;

export type LimitKey = {
  [K in EntitlementKey]: Entitlements[K] extends number ? K : never;
}[EntitlementKey];

export type TestModeLimitKey = keyof typeof TEST_MODE_LIMITS;

export type OrgSettingsView = Pick<
  OrgSettings,
  | 'adsMinutes'
  | 'cleanupMinutes'
  | 'holdMinutes'
  | 'sendTestEmailsToMe'
  | 'companyLogo'
  | 'emailHeaderImage'
  | 'tiktok'
  | 'instagram'
  | 'facebook'
  | 'twitter'
>;

export type OrgSettingsInternal = Pick<
  OrgSettings,
  'companyLogoPublicId' | 'emailHeaderImagePublicId'
> &
  OrgSettingsView;

export type EmailBranding = {
  logoUrl: string | null;
  headerImageUrl: string | null;
  socials: {
    tiktok: string | null;
    instagram: string | null;
    facebook: string | null;
    twitter: string | null;
  };
};

export interface SeatCounts {
  available: number;
  held: number;
  sold: number;
}

/** A showtime with what a listing needs to display it; seat counts are for the request's mode. */
export type ShowtimeView = Omit<Showtime, 'organizationId'> & {
  movie: Pick<
    Movie,
    'id' | 'title' | 'runtimeMinutes' | 'rating' | 'posterUrl'
  >;
  screen: Pick<Screen, 'id' | 'name' | 'format'>;
  currency: string;
  seats: SeatCounts;
};

/** A showtime seat with its label: `id` is the showtime seat id that holds and tickets use. */
export interface InventorySeat extends LabeledSeat {
  id: string;
}

export interface SeatMapView {
  showtimeId: string;
  rows: number;
  columns: number;
  currency: string;
  seats: (InventorySeat & { price: number; available: boolean })[];
}

export type TicketView = Pick<
  Ticket,
  'id' | 'code' | 'checkedInAt' | 'showtimeSeatId'
> & {
  seat: Pick<LabeledSeat, 'rowLabel' | 'number' | 'type'>;
  /** Signed token encoded in the ticket's QR code. */
  qrToken: string;
};

/** Columns kept off reservation responses. */
export type InternalReservationColumns =
  'organizationId' | 'createdByUserId' | 'seatIds' | 'paymentId';

export type RefundView = Pick<
  Refund,
  'id' | 'status' | 'reason' | 'amount' | 'currency' | 'createdAt' | 'updatedAt'
>;

export type ReservationView = Omit<Reservation, InternalReservationColumns> & {
  seats: (InventorySeat & { price: number })[];
  tickets: TicketView[];
  /** Null when no snacks were added. */
  concessions: ReservedConcessions | null;
  refund: RefundView | null;
};

/** A snack and how many. */
export interface ConcessionLine {
  itemId: string;
  quantity: number;
}

export type ConcessionItemView = Omit<
  ConcessionItem,
  'organizationId' | 'livemode' | 'imagePublicId'
> & { imageUrl: string | null; currency: string; available: boolean };

/** What a storefront sees of a menu. */
export type PublicConcessionItem = Pick<
  ConcessionItemView,
  | 'id'
  | 'name'
  | 'description'
  | 'imageUrl'
  | 'category'
  | 'price'
  | 'currency'
  | 'available'
>;

type ConcessionOrderLine = Pick<
  ConcessionOrderItem,
  'itemId' | 'name' | 'price' | 'quantity'
>;

export interface ReservedConcessions {
  id: string;
  items: ConcessionOrderLine[];
  total: number;
  collectedAt: Date | null;
}

/** Snacks sold on their own at the counter. */
export type CounterSaleView = ReservedConcessions &
  Pick<
    ConcessionOrder,
    'livemode' | 'locationId' | 'code' | 'currency' | 'createdAt' | 'refundedAt'
  > & { method: PaymentMethod; refund: RefundView | null };

export const SCAN_RESULTS = [
  'valid',
  'already_used',
  'void',
  'wrong_mode',
  'wrong_location',
  'too_early',
  'not_today',
  'showtime_ended',
  'invalid',
] as const;
export type ScanResult = (typeof SCAN_RESULTS)[number];

export interface ScannedTicket {
  id: string;
  code: string;
  seat: Pick<LabeledSeat, 'rowLabel' | 'number' | 'type'>;
  reservationCode: string;
  customerName: string | null;
  movieTitle: string;
  screenName: string;
  startsAt: Date;
  checkedInAt: Date | null;
}

export interface ScanOutcome {
  result: ScanResult;
  /** Present once the ticket is identified (every result but `invalid` and `wrong_mode`). */
  ticket?: ScannedTicket;
}

/** Dashboard reservation search row. */
export type ReservationSummary = Omit<
  Reservation,
  InternalReservationColumns
> & {
  showtime: Pick<Showtime, 'id' | 'startsAt' | 'locationId'>;
  movieTitle: string;
};

export interface QrTokenPayload {
  ticketId: string;
  livemode: boolean;
}

export type OfflinePayment = {
  method: 'cash' | 'pos';
  amount: number;
  currency: string;
} & (
  | { intent: 'ticket'; reservationId: string }
  | { intent: 'concession'; concessionOrderId: string }
);

export const PAYSTACK_API_URL = 'https://api.paystack.co';

export interface PaystackEnvelope<T> {
  status?: boolean;
  message?: string;
  data?: T;
  /** On lists that come in pages. */
  meta?: { next?: string | null };
}

export interface PaystackInitializeData {
  authorization_url: string;
  access_code: string;
  reference: string;
}

/** The events a webhook can ask for, grouped by kind. */
export type PaystackEventCatalog = Record<string, { event_name: string }[]>;

export interface PaystackWebhookEndpoint {
  webhook_url_code: string;
  webhook_url: string;
}

export interface CheckoutView {
  authorizationUrl: string;
  reference: string;
}

export interface StartCheckoutInput {
  reservationId: string;
  amount: number;
  currency: string;
  email: string;
  callbackUrl: string;
  metadata: Record<string, unknown>;
}

export type PaymentSettlement =
  'confirmed' | 'conflict' | 'duplicate' | 'no_op';

export interface RefundInput {
  paymentId: string;
  reason: RefundReason;
  note?: string;
  userId?: string;
}

export interface PaystackEvent {
  event?: string;
  data?: {
    id?: number | string;
    status?: string;
    reference?: string;
    transaction_reference?: string;
    amount?: number | string;
    currency?: string;
    paid_at?: string | null;
  };
}

export type OrgAlertKind = 'email-delivery-failure' | 'refund-failure';

export type CurrentSubscription = Subscription & { plan: Plan };

export type PlanView = Pick<
  Plan,
  | 'id'
  | 'amount'
  | 'currency'
  | 'discount'
  | 'name'
  | 'key'
  | 'interval'
  | 'tier'
  | 'entitlements'
>;

export type SubscriptionView = Pick<
  Subscription,
  | 'id'
  | 'status'
  | 'currentPeriodEnd'
  | 'currentPeriodStart'
  | 'nextPaymentDate'
  | 'graceEndsAt'
  | 'startedAt'
  | 'cancelAtPeriodEnd'
  | 'pendingPlanId'
> & {
  plan: PlanView;
  /** Its plan is retired, so it ends instead of renewing. */
  isDiscontinued: boolean;
};

export const ACTIVE_SUBSCRIPTION_STATUSES = ['active', 'past_due'] as const;
export type ActiveSubscriptionStatus =
  (typeof ACTIVE_SUBSCRIPTION_STATUSES)[number];

/** Live tickets counted in the usage month. */
export type TicketUsage = {
  used: number;
  limit: number;
  /** `limit × (1 + tickets.hard_stop_pct)`; new live reservations are refused above it. */
  hardStop: number;
  periodStart: Date;
};

export type PlanUsage = {
  locations: number;
  screens: number;
  staff: {
    members: number;
    pendingInvites: number;
  };
  liveApiKeys: number;
  liveWebhookEndpoints: number;
  tickets: TicketUsage;
};

export type BillingOverview = {
  plans: PlanView[];
  subscription: SubscriptionView | null;
  entitlements: Entitlements;
  usage: PlanUsage;
  billingEmail: string | null;
};

export type PlanStatus = 'on_sale' | 'hidden' | 'retired';

/** Enough to tell one cinema from another. */
export type PlatformCinema = Pick<Organization, 'id' | 'name' | 'slug'>;

export const CINEMA_COLUMNS = {
  id: organizations.id,
  name: organizations.name,
  slug: organizations.slug,
};

/** A plan as platform admins see it. */
export type PlatformPlanView = PlanView &
  Pick<Plan, 'planCode' | 'syncedAt'> & {
    status: PlanStatus;
    /** The one an Enterprise plan is for. Null on every other tier. */
    cinema: PlatformCinema | null;
    /** Cinemas on it or moving to it. With any, its code and limits can't change. */
    subscribers: number;
  };

/** A cinema in the platform's list, with its latest subscription. */
export type PlatformCinemaSummary = PlatformCinema & {
  subscription: SubscriptionView | null;
  tickets: TicketUsage;
};

export type PlatformCinemaView = PlatformCinema & {
  billingEmail: string | null;
  subscription: SubscriptionView | null;
  usage: PlanUsage;
  /** What its plan includes, or Basic without one. Custom limits are left out. */
  planLimits: Entitlements;
  customLimits: Pick<
    EntitlementOverride,
    'key' | 'value' | 'reason' | 'setBy' | 'updatedAt'
  >[];
};

/** A message from Paystack about a subscription that Nimbus couldn't use. */
export type PlatformPaymentView = Pick<
  BillingEvent,
  'id' | 'eventType' | 'planCode' | 'subscriptionCode' | 'error' | 'createdAt'
> & {
  /** Null when Nimbus couldn't tell whose it is. */
  cinema: PlatformCinema | null;
  /** Null when no plan in Nimbus has the code. */
  planName: string | null;
  customerEmail: string | null;
  /** Minor units. */
  amount: number | null;
  currency: string | null;
  reference: string | null;
};

export type PlatformLogDetails = {
  from?: string | number | null;
  to?: string | number | null;
  reason?: string;
};

export interface PlanSyncFailure {
  plan: Plan;
  error: unknown;
}

export interface PaystackPlan {
  name: string;
  plan_code: string;
  amount: number;
  interval: string;
  currency: string;
}

export interface SyncedPlan {
  name: string;
  planCode: string;
  amount: number;
  interval: string;
  currency: string;
}

/** Snack sales, kept apart from ticket revenue. */
export type ConcessionFigures = {
  orders: number;
  revenue: number;
  refunds: number;
  netRevenue: number;
};

export type ReportTotals = {
  reservations: number;
  ticketsSold: number;
  /** Everything paid for tickets, including what was later refunded. */
  revenue: number;
  refunds: number;
  netRevenue: number;
  seatsSold: number;
  capacity: number;
  occupancyPct: number;
  concessions: ConcessionFigures;
  currency: string;
};

export type ReportDay = {
  date: string;
  reservations: number;
  ticketsSold: number;
  revenue: number;
  refunds: number;
  netRevenue: number;
  /** Snacks-only sales count on the day they were sold, the rest on the day of the showing. */
  concessions: ConcessionFigures;
};

export type TopMovieReport = {
  movieId: string;
  title: string;
  posterUrl: string | null;
  ticketsSold: number;
  revenue: number;
  netRevenue: number;
};

export type ShowtimeReport = {
  showtimeId: string;
  startsAt: Date;
  movieId: string;
  movieTitle: string;
  posterUrl: string | null;
  screenName: string;
  status: ShowtimeStatus;
  capacity: number;
  seatsSold: number;
  occupancyPct: number;
  reservations: number;
  ticketsSold: number;
  revenue: number;
  refunds: number;
  netRevenue: number;
  concessions: ConcessionFigures;
};

export type ReportSummary = {
  location: { id: string; name: string; timezone: string };
  range: { startDate: string; endDate: string };
  totals: ReportTotals;
  byDay: ReportDay[];
  topMovies: TopMovieReport[];
};

export interface LoadedReport extends ReportSummary {
  rows: ShowtimeReport[];
  counterSales: ConcessionFigures;
}
