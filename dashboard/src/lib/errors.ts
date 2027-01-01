import { ApiError } from './api-client';

/** Replacements for API messages that aren't written for the person reading. */
const MESSAGES: Record<string, string> = {
  payment_provider_unavailable:
    'Paystack isn’t answering right now. Try again in a minute.',
  tmdb_unavailable: 'TMDB isn’t answering right now. Try again in a minute.',
  tmdb_not_configured:
    'Importing from TMDB isn’t set up yet. You can still add movies by hand.',
  tmdb_rejected: 'TMDB turned the request down. Add the movie by hand for now.',
  tmdb_movie_incomplete:
    'TMDB has no running time for this movie, so add it by hand.',
  showtime_overlap:
    'This screen is already busy then. Pick another time or screen.',
  showtime_in_past: 'Pick a time that hasn’t passed yet.',
  showtime_has_reservations:
    'Someone has already booked, so this can only be cancelled.',
  showtime_not_bookable: 'This showing isn’t on sale any more.',
  seats_unavailable: 'Someone else just took one of those seats.',
  concessions_unavailable:
    'Some of those snacks have just run out. Check what’s left, then try again.',
  order_already_collected: 'Someone has already handed these over.',
  order_not_refundable: 'This sale is already refunded.',
  org_not_verified:
    'Live sales open once your live Paystack key and email provider are connected.',
  subscription_inactive: 'Live sales need an active subscription.',
  payment_config_not_verified: 'Connect a working Paystack key first.',
  payment_webhook_unreachable:
    'Paystack couldn’t reach Nimbus. Try again in a minute.',
  email_provider_broken:
    'Email isn’t working right now. Ask an owner to reconnect it in Settings, then try again.',
  email_not_retryable: 'Trying again won’t fix this one.',
  invalid_image: 'Use a PNG, JPEG, WebP or HEIC image.',
  image_upload_failed: 'The image didn’t upload. Try again.',
  last_owner: 'A cinema needs at least one owner. Make someone else one first.',
  invitation_exists: 'They already have an invitation. Send it again instead.',
  billing_email_taken:
    'Another cinema already uses this billing email. Use a different one.',
  plan_not_available: 'This plan can’t be bought just yet. Try again later.',
  plan_discontinued: 'This plan has been discontinued. Choose another one.',
  subscription_exists: 'You already have a plan. Reload the page to see it.',
  subscription_not_linked:
    'Paystack is still setting up your plan. Try again in a minute.',
  subscription_not_cancellable:
    'Paystack is still setting up your plan. Try again in a minute.',
  platform_code_expired:
    'This code has expired or was already used. Send a new one.',
  platform_admin_exists: 'They’re already an admin.',
  platform_admin_blocked: 'This email is blocked. Unblock it first.',
  super_admin_only: 'Only the super admin can perform this action.',
  plan_code_not_found:
    'Paystack has no plan with this code. Check that it’s from the same mode as Nimbus’s key.',
  plan_interval_unsupported: 'Only monthly and annual plans can be sold.',
  plan_interval_mismatch:
    'This code is billed at a different interval. Add it as a new plan instead.',
  plan_not_connected: 'Add its Paystack code first.',
  plan_has_subscribers:
    'A cinema is subscribed to this plan now, so its code and limits are locked.',
  subscription_current: 'This plan is already paid for.',
  grace_already_longer:
    'They already have until then, or longer. Choose a later date.',
  payment_already_handled: 'Someone has already dealt with this one.',
  payment_already_matched: 'Someone has already matched this one.',
  billing_key_rejected:
    'Paystack didn’t accept Nimbus’s own key. Check PAYSTACK_BILLING_SECRET_KEY on the API.',
  invalid_verification_token: 'This link has expired or was already used.',
};

/** What each limit counts, and how to make room. Test mode has its own fixed limits, which no plan changes. */
export const LIMITED = {
  'locations.max': { one: 'location', many: 'locations', room: 'Archive' },
  'screens.max': { one: 'screen', many: 'screens', room: 'Archive' },
  'members.max': { one: 'person', many: 'people', room: 'Remove' },
  'api_keys.live.max': { one: 'live key', many: 'live keys', room: 'Revoke' },
  'api_keys.test.max': { one: 'test key', many: 'test keys', room: 'Revoke' },
  'webhook_endpoints.live.max': {
    one: 'live webhook',
    many: 'live webhooks',
    room: 'Delete',
  },
  'webhook_endpoints.test.max': {
    one: 'test webhook',
    many: 'test webhooks',
    room: 'Delete',
  },
};
type LimitedKey = keyof typeof LIMITED;

/** "1 person", "3 locations" */
export const countOf = (key: LimitedKey, count: number): string =>
  `${count} ${count === 1 ? LIMITED[key].one : LIMITED[key].many}`;

const PRO_FEATURES: Record<string, string> = {
  tmdb_import:
    'Importing from TMDB is part of the Pro plan. You can still add movies by hand.',
  'reports.export': 'Downloading reports is part of the Pro plan.',
  'email.branding': 'Styling your emails is part of the Pro plan.',
};

const PLAN_CONFLICTS: Record<string, (name: string) => string> = {
  plan_code_taken: (name) => `${name} already uses this code.`,
  plan_already_on_sale: (name) =>
    `${name} is on sale. Hide or retire it first.`,
};

/** Why Nimbus couldn't use a payment. */
export const paymentReason = (reason: string | null): string =>
  reason ??
  'Something went wrong in Nimbus. Try again, and check the API’s output if it keeps failing.';

export const errorMessage = (error: unknown): string => {
  if (error instanceof ApiError && error.code in PLAN_CONFLICTS) {
    return PLAN_CONFLICTS[error.code]((error.details as { name: string }).name);
  }
  if (error instanceof ApiError && error.code in MESSAGES) {
    return MESSAGES[error.code];
  }
  if (error instanceof ApiError && error.code === 'payment_failed_again') {
    return paymentReason((error.details as { reason: string | null }).reason);
  }
  if (error instanceof ApiError && error.code === 'feature_not_in_plan') {
    const { key } = error.details as { key: string };
    if (key in PRO_FEATURES) return PRO_FEATURES[key];
  }
  if (error instanceof ApiError && error.code === 'plan_limit_reached') {
    const { key, limit } = error.details as { key: string; limit: number };
    if (key in LIMITED) {
      const { room } = LIMITED[key as LimitedKey];
      const count = countOf(key as LimitedKey, limit);
      return key.includes('.test.')
        ? `You can have ${count} at a time. ${room} one to make room.`
        : `Your plan includes ${count}. ${room} one to make room, or upgrade your plan.`;
    }
  }
  return error instanceof Error
    ? error.message
    : 'Something went wrong. Try again.';
};
