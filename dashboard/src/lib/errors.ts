import { ApiError } from './api-client';

/** Replacements for API messages that aren't written for the person reading. */
const MESSAGES: Record<string, string> = {
  payment_provider_unavailable:
    'Paystack isn’t answering right now. Try again in a minute.',
  invalid_verification_token: 'This link has expired or was already used.',
};

const LIMITED: Record<string, string> = {
  'locations.max': 'locations',
  'screens.max': 'screens',
};

export const errorMessage = (error: unknown): string => {
  if (error instanceof ApiError && error.code in MESSAGES) {
    return MESSAGES[error.code];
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
