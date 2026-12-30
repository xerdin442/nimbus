import { DAY_MS, DAY_SECONDS, HOUR_MS, MINUTE_SECONDS } from '@src/common/util';

export const CODE_LENGTH = 6;
export const CODE_TTL_SECONDS = 10 * MINUTE_SECONDS;
/** One code per email a minute. */
export const CODE_COOLDOWN_SECONDS = MINUTE_SECONDS;
/** Number of wrong codes before the email is blocked, counted across codes. */
export const MAX_CODE_TRIES = 3;
/** The count starts over after a sign-in, or this long after the last wrong code. */
export const TRIES_TTL_SECONDS = 7 * DAY_SECONDS;

export const PLATFORM_SESSION_TTL_MS = 6 * HOUR_MS;
export const PLATFORM_INVITE_TTL_MS = DAY_MS;
/** The furthest ahead an unpaid cinema's deadline can be moved. */
export const DEADLINE_EXTENSION_MAX_MS = 30 * DAY_MS;
/** Well past the last try, so an event still waiting by then was lost on the way. */
export const PAYMENT_OVERDUE_MS = HOUR_MS;
