import type { AccessToken, Mode, Page } from './types';

export const API_URL =
  process.env.NEXT_PUBLIC_API_URL ??
  (process.env.NEXT_PUBLIC_MOCK_API === 'true'
    ? 'https://api.nimbus.example/api'
    : 'http://localhost:3000/api');

const REFRESH_LOCK = 'nimbus-refresh';

export class ApiError extends Error {
  constructor(
    /** 0 when the API could not be reached. */
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/** In memory only: a script injected into the page can't read it from storage. */
let accessToken: string | null = null;
let refreshing: Promise<string | null> | null = null;
let onSignedOut: () => void = () => {};

export const setAccessToken = (token: string | null) => {
  accessToken = token;
};

export const handleSignedOut = (handler: () => void) => {
  onSignedOut = handler;
};

const send = async (path: string, init: RequestInit): Promise<Response> => {
  // The build drops this branch, and the sample data with it, unless the demo is switched on.
  if (process.env.NEXT_PUBLIC_MOCK_API === 'true') {
    const { handleMockRequest } = await import('@/mocks/server');
    return handleMockRequest(path, init);
  }
  try {
    return await fetch(`${API_URL}${path}`, {
      ...init,
      credentials: 'include',
    });
  } catch {
    throw new ApiError(
      0,
      'network_error',
      'Could not reach Nimbus. Check your connection and try again.',
    );
  }
};

const toError = async (res: Response): Promise<ApiError> => {
  const body = (await res.json().catch(() => null)) as {
    error?: {
      code?: string;
      message?: string;
      details?: Record<string, unknown>;
    };
  } | null;

  if (res.status === 429 && !body?.error?.details) {
    return new ApiError(
      429,
      'too_many_attempts',
      'Too many attempts. Wait a minute, then try again.',
    );
  }
  return new ApiError(
    res.status,
    body?.error?.code ?? 'unknown_error',
    body?.error?.message ?? 'Something went wrong. Try again.',
    body?.error?.details,
  );
};

const rotate = async (): Promise<string | null> => {
  const res = await send('/auth/refresh', { method: 'POST' });
  if (res.status === 401) {
    accessToken = null;
    return null;
  }
  if (!res.ok) throw await toError(res);

  const { data } = (await res.json()) as { data: AccessToken };
  accessToken = data.accessToken;
  return accessToken;
};

const withRefreshLock = async (
  task: () => Promise<string | null>,
): Promise<string | null> =>
  typeof navigator !== 'undefined' && navigator.locks
    ? await navigator.locks.request(REFRESH_LOCK, task)
    : task();

/**
 * A new access token from the refresh cookie, or null when signed out. Tabs share the cookie and
 * each refresh replaces it, so refreshes run one at a time: shared in a tab, locked across tabs.
 */
export const refreshAccessToken = (): Promise<string | null> => {
  refreshing ??= withRefreshLock(rotate).finally(() => {
    refreshing = null;
  });
  return refreshing;
};

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  /** Required by routes whose data is separate in test and live. */
  mode?: Mode;
  /** False for the signed-out auth routes: a 401 there is an answer, not an expired token. */
  auth?: boolean;
}

const fetchOk = async (
  path: string,
  { method = 'GET', body, mode, auth = true }: RequestOptions,
): Promise<Response> => {
  const attempt = (token: string | null) =>
    send(path, {
      method,
      headers: {
        // The browser writes a form's own type, with its boundary.
        ...(body === undefined || body instanceof FormData
          ? {}
          : { 'Content-Type': 'application/json' }),
        ...(mode ? { 'X-Nimbus-Mode': mode } : {}),
        ...(auth && token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body:
        body === undefined || body instanceof FormData
          ? body
          : JSON.stringify(body),
    });

  const used = accessToken;
  let res = await attempt(used);

  if (res.status === 401 && auth) {
    // Another request may have refreshed while this one was in flight.
    const token =
      accessToken && accessToken !== used
        ? accessToken
        : await refreshAccessToken();
    if (token) res = await attempt(token);
    if (res.status === 401) {
      accessToken = null;
      onSignedOut();
    }
  }

  if (!res.ok) throw await toError(res);
  return res;
};

const fetchBody = async <T>(
  path: string,
  options: RequestOptions,
): Promise<T | undefined> => {
  // 202 and 204 answers have no body.
  const text = await (await fetchOk(path, options)).text();
  return text ? (JSON.parse(text) as T) : undefined;
};

export const request = async <T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> => (await fetchBody<{ data: T }>(path, options))?.data as T;

/** For lists the API returns in pages. */
export const requestPage = async <T>(
  path: string,
  options: RequestOptions = {},
): Promise<Page<T>> => (await fetchBody<Page<T>>(path, options))!;

export const requestFile = async (
  path: string,
  options: RequestOptions = {},
): Promise<Blob> => (await fetchOk(path, options)).blob();
