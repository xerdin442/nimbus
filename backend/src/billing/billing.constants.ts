import { DAY_MS, MINUTE_MS } from '@src/common/util';

/** How long a past-due subscription keeps working before suspension. */
export const BILLING_GRACE_PERIOD_MS = 7 * DAY_MS;

/** Time to put the replacement on sale, or undo a mistake, before cinemas are emailed. */
export const RETIRED_PLANS_DELAY_MS = 15 * MINUTE_MS;
export const RETIRED_PLANS_EVERY_MS = 15 * MINUTE_MS;
/** How long before renewal a cinema on a retired plan is reminded, then cancelled in Paystack. */
export const DISCONTINUED_REMINDER_MS = 3 * DAY_MS;
export const DISCONTINUED_CANCEL_MS = DAY_MS;

export const BILLING_REFERENCE_PREFIX = 'nmb-sub-';

/** `usage_counters.key` for live tickets sold in the usage month. */
export const USAGE_KEY = 'tickets';

/** The dashboard/email warning fires at this share of the monthly ticket limit. */
export const USAGE_WARNING_RATIO = 0.8;
