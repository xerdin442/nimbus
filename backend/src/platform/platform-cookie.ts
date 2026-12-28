import type { CookieOptions, Request, Response } from 'express';
import { Secrets } from '@src/common/secrets';
import { PLATFORM_SESSION_TTL_MS } from './platform.constants';

export const PLATFORM_COOKIE = 'nimbus_platform';

/** Sent to the platform routes only, so no cinema route ever sees it. */
const cookieOptions: CookieOptions = {
  httpOnly: true,
  secure: !['development', 'test'].includes(Secrets.NODE_ENV),
  sameSite: 'strict',
  path: '/platform',
};

export const readPlatformCookie = (req: Request): string | undefined => {
  const value = (req.cookies as Record<string, unknown>)[PLATFORM_COOKIE];
  return typeof value === 'string' ? value : undefined;
};

export const setPlatformCookie = (res: Response, token: string): void => {
  res.cookie(PLATFORM_COOKIE, token, {
    ...cookieOptions,
    maxAge: PLATFORM_SESSION_TTL_MS,
  });
};

export const clearPlatformCookie = (res: Response): void => {
  res.clearCookie(PLATFORM_COOKIE, cookieOptions);
};
