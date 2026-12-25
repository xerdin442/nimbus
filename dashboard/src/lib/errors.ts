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
  org_not_verified:
    'Live sales open once your live Paystack key and email provider are connected.',
  subscription_inactive: 'Live sales need an active subscription.',
  invalid_verification_token: 'This link has expired or was already used.',
};

const LIMITED: Record<string, string> = {
  'locations.max': 'locations',
  'screens.max': 'screens',
};

const PRO_FEATURES: Record<string, string> = {
  tmdb_import:
    'Importing from TMDB is part of the Pro plan. You can still add movies by hand.',
  'reports.export': 'Downloading reports is part of the Pro plan.',
};

export const errorMessage = (error: unknown): string => {
  if (error instanceof ApiError && error.code in MESSAGES) {
    return MESSAGES[error.code];
  }
  if (error instanceof ApiError && error.code === 'feature_not_in_plan') {
    const { key } = error.details as { key: string };
    if (key in PRO_FEATURES) return PRO_FEATURES[key];
  }
  if (error instanceof ApiError && error.code === 'plan_limit_reached') {
    const { key, limit } = error.details as { key: string; limit: number };
    if (key in LIMITED) {
      return `Your plan includes ${limit} ${LIMITED[key]}. Archive one to make room, or upgrade your plan.`;
    }
  }
  return error instanceof Error
    ? error.message
    : 'Something went wrong. Try again.';
};
