import {
  refreshAccessToken,
  request,
  setAccessToken,
  type RequestOptions,
} from './api-client';
import type {
  AccessToken,
  ApiKey,
  ApiKeyType,
  BillingOverview,
  CreatedApiKey,
  DeviceSession,
  MailConfigInput,
  Mode,
  Organization,
  Session,
  SignupInput,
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
