import type { CookieOptions, Request, Response } from 'express';
import { Secrets } from '@src/common/secrets';
import type { AccessToken, AuthTokens } from '@src/common/types';
import { REFRESH_TOKEN_TTL_MS } from './sessions.service';

export const REFRESH_COOKIE = 'nimbus_refresh';

/**
 * Out of reach of page scripts, sent to the auth routes only, and never on requests other sites
 * start. The dashboard must therefore share a registrable domain with the API
 * (app.example.com and api.example.com).
 */
const cookieOptions: CookieOptions = {
  httpOnly: true,
  secure: !['development', 'test'].includes(Secrets.NODE_ENV),
  sameSite: 'strict',
  path: '/api/auth',
};

export const readRefreshCookie = (req: Request): string | undefined => {
  const value = (req.cookies as Record<string, unknown>)[REFRESH_COOKIE];
  return typeof value === 'string' ? value : undefined;
};

/** Moves the refresh token into its cookie; only the access token is left for the body. */
export const setRefreshCookie = (
  res: Response,
  { refreshToken, ...access }: AuthTokens,
): AccessToken => {
  res.cookie(REFRESH_COOKIE, refreshToken, {
    ...cookieOptions,
    maxAge: REFRESH_TOKEN_TTL_MS,
  });
  return access;
};

export const clearRefreshCookie = (res: Response): void => {
  res.clearCookie(REFRESH_COOKIE, cookieOptions);
};
