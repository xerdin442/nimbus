import { DAY_MS, MINUTE_MS } from '@src/common/util';

/** Longer than a new event's own tries take. */
export const RETRY_EVENTS_EVERY_MS = 15 * MINUTE_MS;
/** How long an event is tried for before Nimbus stops. */
export const RETRY_EVENTS_FOR_MS = 3 * DAY_MS;
