import { pgEnum } from 'drizzle-orm/pg-core';

export const roleEnum = pgEnum('role', ['owner', 'manager', 'staff']);

export const apiKeyTypeEnum = pgEnum('api_key_type', ['publishable', 'secret']);

export const configStatusEnum = pgEnum('config_status', ['verified', 'broken']);

export const paymentProviderEnum = pgEnum('payment_provider', ['paystack']);

export const mailProviderEnum = pgEnum('mail_provider', ['resend', 'brevo']);

export const seatTypeEnum = pgEnum('seat_type', [
  'standard',
  'vip',
  'couple',
  'wheelchair',
]);

export const showtimeStatusEnum = pgEnum('showtime_status', [
  'draft',
  'published',
  'cancelled',
]);

export const showtimeSeatStatusEnum = pgEnum('showtime_seat_status', [
  'available',
  'held',
  'sold',
]);

export const reservationStatusEnum = pgEnum('reservation_status', [
  'pending',
  'confirmed',
  'expired',
  'cancelled',
  'refunded',
]);

export const reservationChannelEnum = pgEnum('reservation_channel', [
  'api',
  'box_office',
]);

/** `online` goes through a payment provider; `cash` and `pos` are box-office methods. */
export const paymentMethodEnum = pgEnum('payment_method', [
  'online',
  'cash',
  'pos',
]);

/** What a payment is for. Snacks bought with tickets are part of the `ticket` payment. */
export const paymentIntentEnum = pgEnum('payment_intent', [
  'ticket',
  'concession',
]);

export const paymentStatusEnum = pgEnum('payment_status', [
  'pending',
  'succeeded',
  'failed',
]);

export const concessionCategoryEnum = pgEnum('concession_category', [
  'popcorn',
  'drinks',
  'snacks',
  'combos',
]);

/** One outgoing webhook delivery attempt log: `pending` until an attempt succeeds or is exhausted. */
export const webhookDeliveryStatusEnum = pgEnum('webhook_delivery_status', [
  'pending',
  'success',
  'failed',
]);

export const refundStatusEnum = pgEnum('refund_status', [
  'pending',
  'processing',
  'needs_attention',
  'processed',
  'failed',
]);

/**
 * `requested`: staff refunded from the dashboard. The others are automatic: the showtime was
 * cancelled, a late payment found its seats taken, or a reservation was paid twice.
 */
export const refundReasonEnum = pgEnum('refund_reason', [
  'requested',
  'showtime_cancelled',
  'payment_conflict',
  'duplicate_payment',
]);

/** Public plans are Basic/Pro monthly/annual; each Enterprise plan belongs to one cinema. */
export const planTierEnum = pgEnum('plan_tier', ['basic', 'pro', 'enterprise']);

/** Paystack plan intervals. Hourly exists for development renewal tests. */
export const planIntervalEnum = pgEnum('plan_interval', [
  'hourly',
  'daily',
  'weekly',
  'monthly',
  'annually',
]);

/**
 * The org's billing relationship. `past_due` is the grace period after a failed renewal;
 * `suspended` is live mode off after grace expires.
 */
export const subscriptionStatusEnum = pgEnum('subscription_status', [
  'active',
  'past_due',
  'suspended',
  'cancelled',
]);

export const emailTypeEnum = pgEnum('email_type', [
  'confirmation',
  'cancellation',
  'refund',
]);

export const emailDeliveryStatusEnum = pgEnum('email_delivery_status', [
  'queued',
  'sent',
  'failed',
  'skipped',
]);

/**
 * Why an email failed or was skipped. `test_mode` and `no_longer_relevant` are skips;
 * the provider values decide whether the dashboard retry button is shown.
 */
export const emailFailureReasonEnum = pgEnum('email_failure_reason', [
  'provider_auth',
  'provider_broken',
  'provider_unavailable',
  'invalid_recipient',
  'test_mode',
  'no_longer_relevant',
]);

/** Staff actions recorded in the activity log. */
export const activityActionEnum = pgEnum('activity_action', [
  'reservation.sold',
  'reservation.refunded',
  'concession.sold',
  'concession.refunded',
  'showtime.cancelled',
  'api_key.created',
  'api_key.rolled',
  'api_key.revoked',
  'email.retried',
]);

export const activityEntityEnum = pgEnum('activity_entity', [
  'reservation',
  'concession_order',
  'showtime',
  'api_key',
  'email_delivery',
]);

/** Changes recorded in the platform's own log. */
export const platformActionEnum = pgEnum('platform_action', [
  'admin.invited',
  'admin.joined',
  'admin.removed',
  'admin.blocked',
  'admin.unblocked',
  'plan.added',
  'plan.code_changed',
  'plan.discount_changed',
  'plan.limits_changed',
  'plan.shown',
  'plan.hidden',
  'plan.retired',
  'plan.restored',
  'cinema.limits_changed',
  'cinema.payment_deadline_extended',
  'payment.matched',
  'payment.retried',
  'payment.ignored',
]);
