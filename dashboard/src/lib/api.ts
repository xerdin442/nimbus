import {
  refreshAccessToken,
  request,
  requestFile,
  requestPage,
  setAccessToken,
  type RequestOptions,
} from './api-client';
import type {
  Access,
  AccessToken,
  ApiKey,
  ApiKeyType,
  BillingOverview,
  Checkout,
  PlanChoice,
  BrandImage,
  CinemaScreen,
  ConcessionInput,
  ConcessionItem,
  CounterSale,
  CounterSaleInput,
  CreatedApiKey,
  DeviceSession,
  EmailDelivery,
  EmailFilters,
  EmailPreview,
  EndpointWithSecret,
  InvitationSent,
  Location,
  LocationInput,
  MailConfig,
  MailConfigInput,
  Mode,
  Movie,
  MovieInput,
  Organization,
  OrganizationSettings,
  PaymentConfig,
  ReportQuery,
  ReportShowtime,
  ReportSummary,
  Reservation,
  ReservationFilters,
  ReservationSummary,
  ReservedConcessions,
  SaleInput,
  ScanInput,
  ScanOutcome,
  ScreenInput,
  SeatLayout,
  SeatLayoutInput,
  Session,
  Showtime,
  ShowtimeInput,
  ShowtimeSeats,
  ShowtimeView,
  SignupInput,
  SocialLinks,
  StockInput,
  Team,
  TmdbResult,
  WebhookDelivery,
  WebhookEndpoint,
  WebhookEndpointInput,
  WebhookFilters,
} from './types';

const signedOut = (
  body: unknown,
  method: RequestOptions['method'] = 'POST',
): RequestOptions => ({ method, body, auth: false });

/** Runs an auth call that starts a session and keeps its access token. */
const startSession = async (path: string, body: unknown): Promise<void> => {
  const { tokens } = await request<{ tokens: AccessToken }>(
    path,
    signedOut(body),
  );
  setAccessToken(tokens.accessToken);
};

const fileForm = (file: File): FormData => {
  const form = new FormData();
  form.append('file', file);
  return form;
};

export const api = {
  auth: {
    /** Null when signed out. */
    session: async (): Promise<Session | null> =>
      (await refreshAccessToken()) ? request<Session>('/auth/me') : null,
    me: () => request<Session>('/auth/me'),
    signup: (input: SignupInput) => startSession('/auth/signup', input),
    login: (input: { email: string; password: string }) =>
      startSession('/auth/login', input),
    acceptInvitation: (input: {
      token: string;
      name?: string;
      password?: string;
    }) => startSession('/auth/invitations/accept', input),
    logout: async () => {
      await request<void>('/auth/logout', signedOut(undefined));
      setAccessToken(null);
    },
    forgotPassword: (email: string) =>
      request<void>('/auth/password/forgot', signedOut({ email })),
    resetPassword: (input: { token: string; password: string }) =>
      request<void>('/auth/password/reset', signedOut(input)),
    verifyEmail: (token: string) =>
      request<void>('/auth/email/verify', signedOut({ token })),
    resendVerification: () =>
      request<void>('/auth/email/resend', { method: 'POST' }),
    devices: () => request<DeviceSession[]>('/auth/sessions'),
    signOutDevice: (id: string) =>
      request<void>(`/auth/sessions/${id}`, { method: 'DELETE' }),
  },

  organization: {
    get: () => request<Organization>('/dashboard/organization'),
    settings: () =>
      request<OrganizationSettings>('/dashboard/organization/settings'),
    update: (
      input: Partial<Pick<Organization, 'name' | 'notificationEmail'>>,
    ) =>
      request<void>('/dashboard/organization', {
        method: 'PATCH',
        body: input,
      }),
    updateSettings: (
      input: Partial<
        Pick<
          OrganizationSettings,
          'adsMinutes' | 'cleanupMinutes' | 'holdMinutes' | 'sendTestEmailsToMe'
        >
      >,
    ) =>
      request<OrganizationSettings>('/dashboard/organization/settings', {
        method: 'PATCH',
        body: input,
      }),
    setSocials: (input: SocialLinks) =>
      request<OrganizationSettings>(
        '/dashboard/organization/settings/branding',
        { method: 'PATCH', body: input },
      ),
    uploadImage: (kind: BrandImage, file: File) =>
      request<OrganizationSettings>(
        `/dashboard/organization/settings/branding/${kind}`,
        { method: 'POST', body: fileForm(file) },
      ),
    removeImage: (kind: BrandImage) =>
      request<OrganizationSettings>(
        `/dashboard/organization/settings/branding/${kind}`,
        { method: 'DELETE' },
      ),
  },

  team: {
    get: () => request<Team>('/dashboard/members'),
    invite: (input: Access & { email: string }) =>
      request<InvitationSent>('/dashboard/members/invitations', {
        method: 'POST',
        body: input,
      }),
    resendInvitation: (id: string) =>
      request<InvitationSent>(`/dashboard/members/invitations/${id}/resend`, {
        method: 'POST',
      }),
    cancelInvitation: (id: string) =>
      request<void>(`/dashboard/members/invitations/${id}`, {
        method: 'DELETE',
      }),
    update: (userId: string, input: Access) =>
      request<void>(`/dashboard/members/${userId}`, {
        method: 'PATCH',
        body: input,
      }),
    remove: (userId: string) =>
      request<void>(`/dashboard/members/${userId}`, { method: 'DELETE' }),
  },

  locations: {
    list: (archived = false) =>
      request<Location[]>(`/dashboard/locations?archived=${archived}`),
    get: (id: string) => request<Location>(`/dashboard/locations/${id}`),
    create: (input: LocationInput) =>
      request<Location>('/dashboard/locations', {
        method: 'POST',
        body: input,
      }),
    update: (id: string, input: LocationInput) =>
      request<Location>(`/dashboard/locations/${id}`, {
        method: 'PATCH',
        body: input,
      }),
    setArchived: (id: string, archived: boolean) =>
      request<Location>(
        `/dashboard/locations/${id}/${archived ? 'archive' : 'unarchive'}`,
        { method: 'POST' },
      ),
  },

  screens: {
    /** Archived ones too. */
    list: (locationId: string) =>
      request<CinemaScreen[]>(`/dashboard/locations/${locationId}/screens`),
    get: (id: string) => request<CinemaScreen>(`/dashboard/screens/${id}`),
    create: (locationId: string, input: ScreenInput) =>
      request<CinemaScreen>(`/dashboard/locations/${locationId}/screens`, {
        method: 'POST',
        body: input,
      }),
    update: (id: string, input: ScreenInput) =>
      request<CinemaScreen>(`/dashboard/screens/${id}`, {
        method: 'PATCH',
        body: input,
      }),
    setArchived: (id: string, archived: boolean) =>
      request<CinemaScreen>(
        `/dashboard/screens/${id}/${archived ? 'archive' : 'unarchive'}`,
        { method: 'POST' },
      ),
    /** Null until a layout is saved. */
    layout: (id: string) =>
      request<SeatLayout | null>(`/dashboard/screens/${id}/layout`),
    /** Saves a new version. Showtimes already published keep the one they have. */
    saveLayout: (id: string, input: SeatLayoutInput) =>
      request<SeatLayout>(`/dashboard/screens/${id}/layout`, {
        method: 'PUT',
        body: input,
      }),
  },

  movies: {
    /** Newest first. */
    list: (mode: Mode, archived: boolean, page: number, limit = 20) =>
      requestPage<Movie>(
        `/dashboard/movies?archived=${archived}&page=${page}&limit=${limit}`,
        { mode },
      ),
    get: (mode: Mode, id: string) =>
      request<Movie>(`/dashboard/movies/${id}`, { mode }),
    create: (mode: Mode, input: MovieInput) =>
      request<Movie>('/dashboard/movies', {
        method: 'POST',
        mode,
        body: input,
      }),
    update: (mode: Mode, id: string, input: MovieInput) =>
      request<Movie>(`/dashboard/movies/${id}`, {
        method: 'PATCH',
        mode,
        body: input,
      }),
    setArchived: (mode: Mode, id: string, archived: boolean) =>
      request<Movie>(
        `/dashboard/movies/${id}/${archived ? 'archive' : 'unarchive'}`,
        { method: 'POST', mode },
      ),
    searchTmdb: (mode: Mode, query: string) =>
      request<TmdbResult[]>(
        `/dashboard/movies/import/tmdb?query=${encodeURIComponent(query)}`,
        { mode },
      ),
    importFromTmdb: (mode: Mode, tmdbId: number) =>
      request<Movie>('/dashboard/movies/import/tmdb', {
        method: 'POST',
        mode,
        body: { tmdbId },
      }),
  },

  showtimes: {
    /** One day at one location, by the location's own clock. */
    list: (mode: Mode, locationId: string, date: string) =>
      request<ShowtimeView[]>(
        `/dashboard/showtimes?locationId=${locationId}&date=${date}`,
        { mode },
      ),
    get: (mode: Mode, id: string) =>
      request<ShowtimeView>(`/dashboard/showtimes/${id}`, { mode }),
    /** Starts as a draft. */
    create: (mode: Mode, input: ShowtimeInput) =>
      request<Showtime>('/dashboard/showtimes', {
        method: 'POST',
        mode,
        body: input,
      }),
    /** Drafts only. */
    update: (
      mode: Mode,
      id: string,
      input: Pick<ShowtimeInput, 'startsAt' | 'prices'>,
    ) =>
      request<Showtime>(`/dashboard/showtimes/${id}`, {
        method: 'PATCH',
        mode,
        body: input,
      }),
    change: (
      mode: Mode,
      id: string,
      action: 'publish' | 'unpublish' | 'cancel',
    ) =>
      request<Showtime>(`/dashboard/showtimes/${id}/${action}`, {
        method: 'POST',
        mode,
      }),
    /** Published ones only. */
    seats: (mode: Mode, id: string) =>
      request<ShowtimeSeats>(`/dashboard/showtimes/${id}/seats`, { mode }),
  },

  reservations: {
    /** Newest first. The code, email and phone must match in full. */
    list: (mode: Mode, filters: ReservationFilters, page: number) =>
      requestPage<ReservationSummary>(
        `/dashboard/reservations?${new URLSearchParams({ ...filters, page: String(page) })}`,
        { mode },
      ),
    get: (mode: Mode, id: string) =>
      request<Reservation>(`/dashboard/reservations/${id}`, { mode }),
    /** Paid at the counter, so the tickets come back with it. */
    sell: (mode: Mode, input: SaleInput) =>
      request<Reservation>('/dashboard/reservations/box-office', {
        method: 'POST',
        mode,
        body: input,
      }),
    /** In full. Works again on a refund that failed. */
    refund: (mode: Mode, id: string, note?: string) =>
      request<Reservation>(`/dashboard/reservations/${id}/refund`, {
        method: 'POST',
        mode,
        body: { note },
      }),
  },

  concessions: {
    /** By category, then name. */
    menu: (mode: Mode, locationId: string) =>
      request<ConcessionItem[]>(
        `/dashboard/concessions/items?${new URLSearchParams({ locationId })}`,
        { mode },
      ),
    create: (
      mode: Mode,
      input: ConcessionInput & {
        locationId: string;
        stockCount: number | null;
      },
    ) =>
      request<ConcessionItem>('/dashboard/concessions/items', {
        method: 'POST',
        mode,
        body: input,
      }),
    update: (mode: Mode, id: string, input: ConcessionInput) =>
      request<ConcessionItem>(`/dashboard/concessions/items/${id}`, {
        method: 'PATCH',
        mode,
        body: input,
      }),
    /** Past orders keep its name and price. */
    remove: (mode: Mode, id: string) =>
      request<void>(`/dashboard/concessions/items/${id}`, {
        method: 'DELETE',
        mode,
      }),
    uploadImage: (mode: Mode, id: string, file: File) =>
      request<ConcessionItem>(`/dashboard/concessions/items/${id}/image`, {
        method: 'POST',
        mode,
        body: fileForm(file),
      }),
    removeImage: (mode: Mode, id: string) =>
      request<ConcessionItem>(`/dashboard/concessions/items/${id}/image`, {
        method: 'DELETE',
        mode,
      }),
    /** Any role. */
    setStock: (mode: Mode, id: string, input: StockInput) =>
      request<ConcessionItem>(`/dashboard/concessions/items/${id}/stock`, {
        method: 'PATCH',
        mode,
        body: input,
      }),
    /** Snacks sold on their own, newest first. The code must match in full. */
    sales: (
      mode: Mode,
      query: { locationId: string; code?: string },
      page: number,
    ) =>
      requestPage<CounterSale>(
        `/dashboard/concessions/orders?${new URLSearchParams({ ...query, page: String(page) })}`,
        { mode },
      ),
    sell: (mode: Mode, input: CounterSaleInput) =>
      request<CounterSale>('/dashboard/concessions/orders', {
        method: 'POST',
        mode,
        body: input,
      }),
    refund: (mode: Mode, id: string, note?: string) =>
      request<CounterSale>(`/dashboard/concessions/orders/${id}/refund`, {
        method: 'POST',
        mode,
        body: { note },
      }),
    /** Hands over a reservation's snacks, once. */
    collect: (mode: Mode, id: string) =>
      request<ReservedConcessions>(
        `/dashboard/concessions/orders/${id}/collect`,
        { method: 'POST', mode },
      ),
  },

  tickets: {
    /** Checks the ticket in when it's good. Every answer is a success, whatever the result. */
    scan: (mode: Mode, input: ScanInput) =>
      request<ScanOutcome>('/dashboard/tickets/scan', {
        method: 'POST',
        mode,
        body: input,
      }),
  },

  /** Live sales only, whatever mode the dashboard is in. */
  reports: {
    summary: (query: ReportQuery) =>
      request<ReportSummary>(
        `/dashboard/reports/summary?${new URLSearchParams({ ...query })}`,
        { mode: 'live' },
      ),
    /** Earliest first. */
    showtimes: (query: ReportQuery, page: number) =>
      requestPage<ReportShowtime>(
        `/dashboard/reports/showtimes?${new URLSearchParams({ ...query, page: String(page) })}`,
        { mode: 'live' },
      ),
    /** Every showing as a CSV file. */
    export: (query: ReportQuery) =>
      requestFile(
        `/dashboard/reports/export?${new URLSearchParams({ ...query })}`,
        { mode: 'live' },
      ),
  },

  payments: {
    /** Null until a key is connected. */
    get: (mode: Mode) =>
      request<PaymentConfig | null>('/dashboard/payments/config', { mode }),
    connect: (mode: Mode, secretKey: string) =>
      request<{ isVerified: boolean }>('/dashboard/payments/config', {
        method: 'PUT',
        mode,
        body: { secretKey },
      }),
    /** Connecting a key does this too. This is for when it didn’t work then. */
    verifyWebhook: (mode: Mode) =>
      request<PaymentConfig>('/dashboard/payments/config/webhooks/verify', {
        method: 'POST',
        mode,
      }),
  },

  emails: {
    /** Null until a provider is connected. */
    get: () => request<MailConfig | null>('/dashboard/emails/config'),
    connect: (input: MailConfigInput) =>
      request<{ isVerified: boolean }>('/dashboard/emails/config', {
        method: 'PUT',
        body: input,
      }),
    /** Newest first. */
    list: (mode: Mode, filters: EmailFilters, page: number, limit = 20) =>
      requestPage<EmailDelivery>(
        `/dashboard/emails/deliveries?${new URLSearchParams({ ...filters, page: String(page), limit: String(limit) })}`,
        { mode },
      ),
    preview: (mode: Mode, id: string) =>
      request<EmailPreview>(`/dashboard/emails/deliveries/${id}/preview`, {
        mode,
      }),
    retry: (mode: Mode, id: string) =>
      request<void>(`/dashboard/emails/deliveries/${id}/retry`, {
        method: 'POST',
        mode,
      }),
    /** Only the failures another try can fix. */
    retryFailed: (mode: Mode) =>
      request<{ retried: number }>('/dashboard/emails/deliveries/retry', {
        method: 'POST',
        mode,
        body: { status: 'failed' },
      }),
  },

  webhooks: {
    endpoints: (mode: Mode) =>
      request<WebhookEndpoint[]>('/dashboard/webhooks/endpoints', { mode }),
    create: (mode: Mode, input: WebhookEndpointInput) =>
      request<EndpointWithSecret>('/dashboard/webhooks/endpoints', {
        method: 'POST',
        mode,
        body: input,
      }),
    update: (
      mode: Mode,
      id: string,
      input: Partial<WebhookEndpointInput & { enabled: boolean }>,
    ) =>
      request<WebhookEndpoint>(`/dashboard/webhooks/endpoints/${id}`, {
        method: 'PATCH',
        mode,
        body: input,
      }),
    /** The old secret stops working straight away. */
    rotate: (mode: Mode, id: string) =>
      request<EndpointWithSecret>(
        `/dashboard/webhooks/endpoints/${id}/rotate`,
        { method: 'POST', mode },
      ),
    /** Its deliveries go with it. */
    remove: (mode: Mode, id: string) =>
      request<void>(`/dashboard/webhooks/endpoints/${id}`, {
        method: 'DELETE',
        mode,
      }),
    /** Newest first. */
    deliveries: (mode: Mode, filters: WebhookFilters, page: number) =>
      requestPage<WebhookDelivery>(
        `/dashboard/webhooks/deliveries?${new URLSearchParams({ ...filters, page: String(page) })}`,
        { mode },
      ),
  },

  billing: {
    get: () => request<BillingOverview>('/dashboard/billing'),
    subscribe: (choice: PlanChoice) =>
      request<Checkout>('/dashboard/billing/subscribe', {
        method: 'POST',
        body: choice,
      }),
    upgrade: (choice: PlanChoice) =>
      request<Checkout>('/dashboard/billing/upgrade', {
        method: 'POST',
        body: choice,
      }),
    /** Takes effect when the paid period ends. */
    downgrade: (planId: string) =>
      request<{ pendingPlanId: string; startsAt: string }>(
        '/dashboard/billing/downgrade',
        { method: 'POST', body: { planId } },
      ),
    /** From a discontinued plan to its replacement, when the paid period ends. */
    switchPlan: () =>
      request<{ pendingPlanId: string; startsAt: string }>(
        '/dashboard/billing/switch',
        { method: 'POST' },
      ),
    cancel: () =>
      request<{ cancelAtPeriodEnd: boolean }>('/dashboard/billing/cancel', {
        method: 'POST',
      }),
    payNow: () =>
      request<Checkout>('/dashboard/billing/pay-now', { method: 'POST' }),
    /** Paystack's page for changing the card. */
    cardLink: () => request<{ link: string }>('/dashboard/billing/manage-link'),
  },

  apiKeys: {
    list: (mode: Mode) => request<ApiKey[]>('/dashboard/api-keys', { mode }),
    create: (mode: Mode, type: ApiKeyType) =>
      request<CreatedApiKey>('/dashboard/api-keys', {
        method: 'POST',
        mode,
        body: { type },
      }),
    /** Replaces a key. The old one stops working straight away. */
    roll: (mode: Mode, id: string) =>
      request<CreatedApiKey>(`/dashboard/api-keys/${id}/roll`, {
        method: 'POST',
        mode,
      }),
    revoke: (mode: Mode, id: string) =>
      request<ApiKey>(`/dashboard/api-keys/${id}`, { method: 'DELETE', mode }),
  },
};
