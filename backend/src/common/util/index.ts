import { randomBytes, randomInt } from 'crypto';
import { ThrottlerModuleOptions, ThrottlerOptions } from '@nestjs/throttler';
import { Secrets } from '@src/common/secrets';

export const SECOND_MS = 1000;
export const MINUTE_MS = 60 * SECOND_MS;
export const HOUR_MS = 60 * MINUTE_MS;
export const DAY_MS = 24 * HOUR_MS;

/** For APIs that take whole seconds, such as Redis expiry and JWT lifetimes. */
export const MINUTE_SECONDS = 60;
export const HOUR_SECONDS = 60 * MINUTE_SECONDS;
export const DAY_SECONDS = 24 * HOUR_SECONDS;

export const REQUEST_TIMEOUT_MS = 10 * SECOND_MS;

/** Longer user agents are cut before a session is saved. */
export const USER_AGENT_MAX = 512;

/** Such as PLN_abc123. */
export const PAYSTACK_PLAN_CODE = /^PLN_\w{1,60}$/;

export const randomAlphanumeric = (length: number): string => {
  const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = randomBytes(length);

  let result = '';
  for (let i = 0; i < length; i++) {
    result += alphabet[bytes[i] % alphabet.length];
  }

  return result;
};

/** No 0/O, 1/I/L or U: codes are read aloud and typed in by box-office staff. */
const CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTVWXYZ';

/** Length of the codes customers quote: reservations and counter sales. */
export const ORDER_CODE_LENGTH = 8;

/** Human-friendly code for reservations, counter sales and tickets */
export const randomCode = (length: number): string =>
  Array.from(
    { length },
    () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)],
  ).join('');

export const THROTTLER_SECONDS = 'Seconds';
export const THROTTLER_MINUTES = 'Minutes';

export const applyThrottlerConfig = (): ThrottlerModuleOptions => {
  const throttles: ThrottlerOptions[] = [
    {
      name: THROTTLER_SECONDS,
      ttl: SECOND_MS,
      limit: Secrets.RATE_LIMITING_PER_SECOND,
    },
    {
      name: THROTTLER_MINUTES,
      ttl: MINUTE_MS,
      limit: Secrets.RATE_LIMITING_PER_MINUTE,
    },
  ];

  return Secrets.NODE_ENV !== 'test' ? throttles : [];
};

/** The noun for `count` of something: pluralize('session', 2) is "sessions". */
export const pluralize = (noun: string, count: number): string =>
  count === 1 ? noun : `${noun}s`;
