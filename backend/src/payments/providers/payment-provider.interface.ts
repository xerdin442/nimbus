import { CheckoutView } from '@src/common/types';
import type { RefundStatus } from '@src/db/schema/types';

export interface InitializePaymentInput {
  email: string;
  /** Minor units. */
  amount: number;
  currency: string;
  reference: string;
  callbackUrl: string;
  metadata: Record<string, unknown>;
}

export interface ProviderTransaction {
  status: string;
  transactionId: string;
  reference: string;
  amount: number;
  currency: string;
  paidAt: Date | null;
}

export interface ProviderRefund {
  refundId: string;
  status: RefundStatus;
}

export interface PaymentProvider {
  /** Resolves if the key is accepted; throws PaymentProviderError otherwise. */
  verifyCredentials(secretKey: string): Promise<void>;
  initialize(
    secretKey: string,
    input: InitializePaymentInput,
  ): Promise<CheckoutView>;
  verify(secretKey: string, reference: string): Promise<ProviderTransaction>;
  refund(secretKey: string, reference: string): Promise<ProviderRefund>;
  /** Has the account send its payment events to `url`. Returns the endpoint's code. */
  registerWebhook(secretKey: string, url: string): Promise<string>;
  /** Whether a test event sent to the endpoint got through. */
  pingWebhook(secretKey: string, code: string): Promise<boolean>;
  verifyWebhookSignature(
    secretKey: string,
    rawBody: Buffer,
    signature: string,
  ): boolean;
}

/**
 * - `auth`: key rejected → the org's config becomes `broken`.
 * - `rejected`: the provider refused this request (unknown reference, already refunded…).
 * - `unavailable`: provider down / rate limited / timeout — the key isn't judged.
 */
export type PaymentFailureKind = 'auth' | 'rejected' | 'unavailable';

export class PaymentProviderError extends Error {
  constructor(
    readonly kind: PaymentFailureKind,
    message: string,
  ) {
    super(message);
    this.name = 'PaymentProviderError';
  }
}
