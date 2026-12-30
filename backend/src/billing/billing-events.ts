/** A problem with an event that platform admins can read and act on. */
export class BillingEventError extends Error {}

export interface PaystackBillingEventData {
  id?: string | number;
  status?: string;
  reference?: string;
  amount?: number;
  currency?: string;
  created_at?: string;
  createdAt?: string;
  paid_at?: string | null;
  next_payment_date?: string | null;
  subscription_code?: string;
  email_token?: string;
  invoice_code?: string;
  /** On expiring cards, e.g. "12/2026". */
  expiry_date?: string;
  authorization?: {
    authorization_code?: string;
  };
  customer?: {
    email?: string;
    customer_code?: string;
  };
  plan?: {
    plan_code?: string;
  };
  subscription?: {
    subscription_code?: string;
    email_token?: string;
    next_payment_date?: string | null;
    status?: string;
  };
  metadata?: {
    orgId?: string;
    planId?: string;
    subscriptionId?: string;
    /** The Paystack subscription this checkout takes over from. */
    replaces?: string;
  };
}

/** As it arrives: subscription.expiring_cards lists every affected subscription in one event. */
export interface PaystackBillingWebhook {
  event?: string;
  data?: PaystackBillingEventData | PaystackBillingEventData[];
}

export interface PaystackBillingEvent {
  event?: string;
  data?: PaystackBillingEventData;
}
