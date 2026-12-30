import {
  ApiError,
  request,
  requestPage,
  type RequestOptions,
} from './api-client';
import type {
  NewPlan,
  PaystackPlan,
  PlanEntitlements,
  PlanChanges,
  PlatformAdmin,
  PlatformCinema,
  PlatformCinemaSummary,
  PlatformCinemaView,
  PlatformPayment,
  PlatformLog,
  PlatformPlan,
  PlatformSession,
} from './types';

let onSignedOut: () => void = () => {};

/** Called when the six hours are up, or when this admin is removed. */
export const handlePlatformSignedOut = (handler: () => void) => {
  onSignedOut = handler;
};

const isSignedOut = (error: unknown): boolean =>
  error instanceof ApiError && error.status === 401;

/** The platform has a cookie of its own, so a cinema's access token is never sent along. */
const own = (options: RequestOptions = {}): RequestOptions => ({
  ...options,
  auth: false,
});

const signedIn = async <T>(call: Promise<T>): Promise<T> => {
  try {
    return await call;
  } catch (error) {
    if (isSignedOut(error)) onSignedOut();
    throw error;
  }
};

export const platformApi = {
  requestCode: (email: string) =>
    request<void>(
      '/platform/auth/code',
      own({ method: 'POST', body: { email } }),
    ),
  signIn: (email: string, code: string) =>
    request<void>(
      '/platform/auth/sign-in',
      own({ method: 'POST', body: { email, code } }),
    ),
  signOut: () =>
    request<void>('/platform/auth/sign-out', own({ method: 'POST' })),
  /** Null when signed out. */
  session: async (): Promise<PlatformSession | null> => {
    try {
      return await request<PlatformSession>('/platform/auth/me', own());
    } catch (error) {
      if (isSignedOut(error)) return null;
      throw error;
    }
  },

  admins: () => signedIn(request<PlatformAdmin[]>('/platform/admins', own())),
  invite: (email: string) =>
    signedIn(
      request<{ admin: PlatformAdmin; emailSent: boolean }>(
        '/platform/admins',
        own({ method: 'POST', body: { email } }),
      ),
    ),
  remove: (id: string) =>
    signedIn(
      request<void>(`/platform/admins/${id}`, own({ method: 'DELETE' })),
    ),
  unblock: (id: string) =>
    signedIn(
      request<void>(`/platform/admins/${id}/unblock`, own({ method: 'POST' })),
    ),
  /** Unpaid ones first, then by name. */
  cinemas: (search: string, page = 1) =>
    signedIn(
      requestPage<PlatformCinemaSummary>(
        `/platform/cinemas?search=${encodeURIComponent(search)}&page=${page}`,
        own(),
      ),
    ),
  cinema: (id: string) =>
    signedIn(request<PlatformCinemaView>(`/platform/cinemas/${id}`, own())),
  /** `limits` are all the custom ones. The rest come from the plan. */
  setLimits: ({
    id,
    ...body
  }: {
    id: string;
    limits: Partial<PlanEntitlements>;
    reason: string;
  }) =>
    signedIn(
      request<PlatformCinemaView>(
        `/platform/cinemas/${id}/limits`,
        own({ method: 'PUT', body }),
      ),
    ),
  extendPaymentDeadline: ({ id, until }: { id: string; until: string }) =>
    signedIn(
      request<PlatformCinemaView>(
        `/platform/cinemas/${id}/extend-grace-period`,
        own({ method: 'POST', body: { until } }),
      ),
    ),
  /** Newest first. */
  payments: (page: number) =>
    signedIn(
      requestPage<PlatformPayment>(`/platform/payments?page=${page}`, own()),
    ),
  /** Also matches everything else that's waiting from the same customer. */
  matchPayment: ({ id, cinema }: { id: string; cinema: PlatformCinema }) =>
    signedIn(
      request<{ matched: number; failed: number }>(
        `/platform/payments/${id}/match`,
        own({ method: 'POST', body: { organizationId: cinema.id } }),
      ),
    ),
  retryPayment: (id: string) =>
    signedIn(
      request<void>(`/platform/payments/${id}/retry`, own({ method: 'POST' })),
    ),
  ignorePayment: (id: string) =>
    signedIn(
      request<void>(`/platform/payments/${id}/ignore`, own({ method: 'POST' })),
    ),
  plans: () => signedIn(request<PlatformPlan[]>('/platform/plans', own())),
  lookupPlan: (planCode: string) =>
    signedIn(
      request<PaystackPlan>(
        '/platform/plans/lookup',
        own({ method: 'POST', body: { planCode } }),
      ),
    ),
  addPlan: (plan: NewPlan) =>
    signedIn(
      request<PlatformPlan>(
        '/platform/plans',
        own({ method: 'POST', body: plan }),
      ),
    ),
  changePlan: ({ id, ...changes }: PlanChanges & { id: string }) =>
    signedIn(
      request<PlatformPlan>(
        `/platform/plans/${id}`,
        own({ method: 'PATCH', body: changes }),
      ),
    ),
  refreshPrices: () =>
    signedIn(
      request<{ changed: number; failed: { name: string; reason: string }[] }>(
        '/platform/plans/refresh',
        own({ method: 'POST' }),
      ),
    ),
  logs: (page: number) =>
    signedIn(requestPage<PlatformLog>(`/platform/logs?page=${page}`, own())),
};
