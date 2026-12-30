import { formatMoney } from './money';
import type { PlatformPayment } from './types';

const LABELS: Record<string, string> = {
  'charge.success': 'Payment received',
  'subscription.create': 'Subscription started',
  'invoice.create': 'Renewal coming up',
  'invoice.update': 'Renewal updated',
  'invoice.payment_failed': 'Renewal payment failed',
  'subscription.not_renew': 'Renewal turned off',
  'subscription.disable': 'Subscription ended',
  'subscription.expiring_cards': 'Card about to expire',
};

/** What happened, in place of Paystack's name for it. */
export const paymentTitle = ({
  eventType,
  amount,
  currency,
}: Pick<PlatformPayment, 'eventType' | 'amount' | 'currency'>): string => {
  const label = LABELS[eventType] ?? eventType;
  return eventType === 'charge.success' && amount !== null && currency
    ? `${formatMoney(amount, currency)} received`
    : label;
};
