import type { DeliveryStatus, WebhookEvent } from './types';

export const EVENT_LABELS: Record<WebhookEvent, string> = {
  'reservation.confirmed': 'Reservation confirmed',
  'reservation.cancelled': 'Reservation cancelled',
  'reservation.expired': 'Reservation expired',
  'reservation.refunded': 'Reservation refunded',
  'ticket.checked_in': 'Ticket checked in',
};

export const EVENT_HINTS: Record<WebhookEvent, string> = {
  'reservation.confirmed': 'Someone paid online. Counter sales aren’t sent.',
  'reservation.cancelled': 'It was cancelled before it was paid for.',
  'reservation.expired': 'Time to pay ran out and the seats went back on sale.',
  'reservation.refunded': 'The money is on its way back.',
  'ticket.checked_in': 'A ticket was scanned at the door.',
};

export const DELIVERY_LABELS: Record<DeliveryStatus, string> = {
  success: 'Delivered',
  pending: 'Sending',
  failed: 'Failed',
};
