import 'server-only';
import { IS_MOCK } from './site';

const API_URL = process.env.NIMBUS_API_URL ?? 'http://localhost:3000/api';

/** The keys never reach the browser: every call to Nimbus goes through this server. */
const KEYS = {
  publishable: process.env.NIMBUS_PUBLISHABLE_KEY,
  secret: process.env.NIMBUS_SECRET_KEY,
};

export const isTestMode = (): boolean =>
  IS_MOCK || Boolean(KEYS.secret?.startsWith('sk_test_'));

export const callNimbus = (
  path: string,
  key: keyof typeof KEYS,
  init: { method?: string; body?: string; idempotencyKey?: string } = {},
): Promise<Response> =>
  fetch(`${API_URL}/v1${path}`, {
    method: init.method,
    body: init.body,
    cache: 'no-store',
    headers: {
      Authorization: `Bearer ${KEYS[key]}`,
      ...(init.body && { 'Content-Type': 'application/json' }),
      ...(init.idempotencyKey && { 'Idempotency-Key': init.idempotencyKey }),
    },
  });
