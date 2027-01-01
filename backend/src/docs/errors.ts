import { applyDecorators, HttpStatus } from '@nestjs/common';
import { ApiResponse, getSchemaPath } from '@nestjs/swagger';
import { ErrorModel } from './models';

/** Every error the public API answers with: its status, what it means and a sample message. */
export const API_ERRORS = {
  'Bad Request': {
    status: HttpStatus.BAD_REQUEST,
    meaning:
      'Something in the request is missing or not valid. The message says what.',
    message: 'seatIds must contain at least 1 elements',
  },
  Unauthorized: {
    status: HttpStatus.UNAUTHORIZED,
    meaning: 'The API key is missing, mistyped or revoked.',
    message: 'Invalid API key',
  },
  subscription_inactive: {
    status: HttpStatus.PAYMENT_REQUIRED,
    meaning: 'A live key was used without an active Nimbus plan.',
    message: 'An active subscription is required for live mode',
  },
  secret_key_required: {
    status: HttpStatus.FORBIDDEN,
    meaning: 'A publishable key was used where only a secret key works.',
    message: 'This endpoint requires a secret key; never use it from a browser',
  },
  ticket_quota_exceeded: {
    status: HttpStatus.FORBIDDEN,
    meaning:
      'The cinema has sold every live ticket its plan allows this month.',
    message: 'Your plan allows 5400 live tickets this month',
  },
  'Not Found': {
    status: HttpStatus.NOT_FOUND,
    meaning:
      'Nothing has that id in the key’s mode. A showtime also has to be published.',
    message: 'Showtime not found',
  },
  seats_unavailable: {
    status: HttpStatus.CONFLICT,
    meaning:
      'Someone else has at least one of the seats, so none were held. `details.seatIds` lists them.',
    message: 'One or more seats are no longer available',
    details: { seatIds: ['c1a7f0de-5b0b-4f0e-9d55-0f6c2d1b7a11'] },
  },
  concessions_unavailable: {
    status: HttpStatus.CONFLICT,
    meaning:
      'At least one snack has run out or isn’t on this location’s menu, so nothing was held. `details.itemIds` lists them.',
    message: 'One or more snacks are no longer available',
    details: { itemIds: ['d4b6c8e0-2f1a-4c3d-9e5f-7a8b9c0d1e08'] },
  },
  showtime_not_bookable: {
    status: HttpStatus.CONFLICT,
    meaning: 'The showtime has started or was cancelled.',
    message: 'Ticket sales for this showtime has closed',
  },
  reservation_not_payable: {
    status: HttpStatus.CONFLICT,
    meaning:
      'The hold ran out, or the reservation is already paid or cancelled.',
    message: 'The hold on these seats has expired; create a new reservation',
  },
  reservation_not_cancellable: {
    status: HttpStatus.CONFLICT,
    meaning:
      'Only an unpaid reservation can be cancelled. Paid ones are refunded from the dashboard.',
    message: 'Confirmed reservations are refunded, not cancelled',
  },
  request_in_progress: {
    status: HttpStatus.CONFLICT,
    meaning:
      'The first request with this `Idempotency-Key` hasn’t finished. Wait a moment and try again.',
    message: 'A request with this Idempotency-Key is still being processed',
  },
  idempotency_key_reused: {
    status: HttpStatus.UNPROCESSABLE_ENTITY,
    meaning: 'This `Idempotency-Key` was already used for a different request.',
    message: 'This Idempotency-Key was used for a different request',
  },
  payment_provider_rejected: {
    status: HttpStatus.UNPROCESSABLE_ENTITY,
    meaning: 'Paystack turned the payment down. The message is Paystack’s own.',
    message: 'Invalid Email Address Passed',
  },
  rate_limit_exceeded: {
    status: HttpStatus.TOO_MANY_REQUESTS,
    meaning:
      'A live key sent more requests in one second than the plan allows. `details.limit` is the limit.',
    message: 'Your plan allows 10 requests per second',
    details: { limit: 10 },
  },
  payment_provider_unavailable: {
    status: HttpStatus.SERVICE_UNAVAILABLE,
    meaning:
      'Paystack isn’t connected in this mode, or it can’t be reached right now. The status is 502 when Paystack didn’t answer.',
    message: 'Online booking is temporarily unavailable',
  },
  payment_webhook_not_verified: {
    status: HttpStatus.SERVICE_UNAVAILABLE,
    meaning:
      'The cinema hasn’t finished connecting Paystack, so it can’t sell online yet.',
    message:
      'Online payments cannot start until webhook verification is complete',
  },
} as const satisfies Record<
  string,
  {
    status: HttpStatus;
    meaning: string;
    message: string;
    details?: Record<string, unknown>;
  }
>;

export type ApiErrorCode = keyof typeof API_ERRORS;

/** Documents the errors a route can answer with. One response per status, one example per code. */
export const ApiErrors = (...codes: ApiErrorCode[]) => {
  const byStatus = new Map<HttpStatus, ApiErrorCode[]>();
  for (const code of codes) {
    const { status } = API_ERRORS[code];
    byStatus.set(status, [...(byStatus.get(status) ?? []), code]);
  }

  return applyDecorators(
    ...[...byStatus].map(([status, group]) =>
      ApiResponse({
        status,
        description: group.map((code) => API_ERRORS[code].meaning).join(' '),
        content: {
          'application/json': {
            schema: { $ref: getSchemaPath(ErrorModel) },
            examples: Object.fromEntries(
              group.map((code) => {
                const { meaning, message, ...rest } = API_ERRORS[code];
                return [
                  code,
                  {
                    summary: meaning,
                    value: {
                      error: {
                        code,
                        message,
                        ...('details' in rest && { details: rest.details }),
                      },
                    },
                  },
                ];
              }),
            ),
          },
        },
      }),
    ),
  );
};
