import {
  refreshAccessToken,
  request,
  requestFile,
  requestPage,
  setAccessToken,
  type RequestOptions,
} from './api-client';
import type {
  AccessToken,
  ApiKey,
  ApiKeyType,
  BillingOverview,
  CinemaScreen,
  CreatedApiKey,
  DeviceSession,
  Location,
  LocationInput,
  MailConfigInput,
  Mode,
  Movie,
  MovieInput,
  Organization,
  OrganizationSettings,
  ReportQuery,
  ReportShowtime,
  ReportSummary,
  Reservation,
  ReservationFilters,
  ReservationSummary,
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
  TmdbResult,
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
    connect: (mode: Mode, secretKey: string) =>
      request<{ isVerified: boolean }>('/dashboard/payments/config', {
        method: 'PUT',
        mode,
        body: { secretKey },
      }),
  },

  emails: {
    connect: (input: MailConfigInput) =>
      request<{ isVerified: boolean }>('/dashboard/emails/config', {
        method: 'PUT',
        body: input,
      }),
  },

  billing: {
    get: () => request<BillingOverview>('/dashboard/billing'),
  },

  apiKeys: {
    list: (mode: Mode) => request<ApiKey[]>('/dashboard/api-keys', { mode }),
    create: (mode: Mode, type: ApiKeyType) =>
      request<CreatedApiKey>('/dashboard/api-keys', {
        method: 'POST',
        mode,
        body: { type },
      }),
  },
};
