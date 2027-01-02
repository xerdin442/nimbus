import { createHmac, timingSafeEqual } from 'crypto';
import { Injectable } from '@nestjs/common';
import type { RefundStatus } from '@src/db/schema/types';
import {
  InitializePaymentInput,
  PaymentProvider,
  PaymentProviderError,
  ProviderRefund,
  ProviderTransaction,
} from './payment-provider.interface';
import { REQUEST_TIMEOUT_MS } from '@src/common/util';
import {
  CheckoutView,
  PAYSTACK_API_URL,
  PaystackEnvelope,
  PaystackEventCatalog,
  PaystackInitializeData,
  PaystackWebhookEndpoint,
} from '@src/common/types';

const WEBHOOKS_PATH = '/integration/webhooks';
const WEBHOOK_ENDPOINTS_PATH = `${WEBHOOKS_PATH}/endpoints`;

export const toRefundStatus = (status: string): RefundStatus => {
  switch (status) {
    case 'processing':
    case 'processed':
    case 'failed':
      return status;
    case 'needs-attention':
    case 'needs_attention':
      return 'needs_attention';
    default:
      return 'pending';
  }
};

@Injectable()
export class PaystackProvider implements PaymentProvider {
  async verifyCredentials(secretKey: string): Promise<void> {
    await this.request(secretKey, 'GET', '/transaction?perPage=1');
  }

  async initialize(
    secretKey: string,
    input: InitializePaymentInput,
  ): Promise<CheckoutView> {
    const data = await this.request<PaystackInitializeData>(
      secretKey,
      'POST',
      '/transaction/initialize',
      {
        email: input.email,
        amount: input.amount,
        currency: input.currency,
        reference: input.reference,
        callback_url: input.callbackUrl,
        metadata: JSON.stringify(input.metadata),
      },
    );

    return {
      authorizationUrl: data.authorization_url,
      reference: data.reference,
    };
  }

  async verify(
    secretKey: string,
    reference: string,
  ): Promise<ProviderTransaction> {
    const data = await this.request<{
      id: number | string;
      status: string;
      reference: string;
      amount: number;
      currency: string;
      paid_at?: string | null;
    }>(
      secretKey,
      'GET',
      `/transaction/verify/${encodeURIComponent(reference)}`,
    );

    return {
      status: data.status,
      transactionId: String(data.id),
      reference: data.reference,
      amount: data.amount,
      currency: data.currency,
      paidAt: data.paid_at ? new Date(data.paid_at) : null,
    };
  }

  async refund(secretKey: string, reference: string): Promise<ProviderRefund> {
    const data = await this.request<{ id: number | string; status: string }>(
      secretKey,
      'POST',
      '/refund',
      { transaction: reference },
    );

    return { refundId: String(data.id), status: toRefundStatus(data.status) };
  }

  async registerWebhook(secretKey: string, url: string): Promise<string> {
    const events = await this.webhookEvents(secretKey);
    const existing = await this.findWebhook(secretKey, url);
    const endpoint = existing
      ? await this.request<PaystackWebhookEndpoint>(
          secretKey,
          'PATCH',
          `${WEBHOOK_ENDPOINTS_PATH}/${existing}`,
          { events, enabled: true },
        )
      : await this.request<PaystackWebhookEndpoint>(
          secretKey,
          'POST',
          WEBHOOK_ENDPOINTS_PATH,
          { name: 'Nimbus', url, events },
        );
    return endpoint.webhook_url_code;
  }

  async pingWebhook(secretKey: string, code: string): Promise<boolean> {
    const { ok } = await this.request<{ ok: boolean }>(
      secretKey,
      'POST',
      `${WEBHOOK_ENDPOINTS_PATH}/${code}/ping`,
    );
    return ok;
  }

  verifyWebhookSignature(
    secretKey: string,
    rawBody: Buffer,
    signature: string,
  ): boolean {
    const expected = createHmac('sha512', secretKey).update(rawBody).digest();
    const given = Buffer.from(signature, 'hex');
    return given.length === expected.length && timingSafeEqual(given, expected);
  }

  /** Paystack refuses a webhook that names any event missing from its catalog. */
  private async webhookEvents(secretKey: string): Promise<string[]> {
    const catalog = await this.request<PaystackEventCatalog>(
      secretKey,
      'GET',
      `${WEBHOOKS_PATH}/events-catalog`,
    );
    const refundEvents = Object.values(catalog ?? {})
      .flat()
      .map(({ event_name }) => event_name)
      .filter((name) => name.startsWith('refund.'));
    return ['charge.success', ...refundEvents];
  }

  private async findWebhook(
    secretKey: string,
    url: string,
  ): Promise<string | null> {
    let next: string | null | undefined;
    do {
      const page = await this.send<PaystackWebhookEndpoint[]>(
        secretKey,
        'GET',
        next
          ? `${WEBHOOK_ENDPOINTS_PATH}?next=${encodeURIComponent(next)}`
          : WEBHOOK_ENDPOINTS_PATH,
      );
      const match = page.data?.find(({ webhook_url }) => webhook_url === url);
      if (match) return match.webhook_url_code;
      next = page.meta?.next;
    } while (next);
    return null;
  }

  private async request<T = unknown>(
    ...args: Parameters<PaystackProvider['send']>
  ): Promise<T> {
    return (await this.send<T>(...args)).data as T;
  }

  private async send<T>(
    secretKey: string,
    method: 'GET' | 'POST' | 'PATCH',
    path: string,
    body?: Record<string, unknown>,
  ): Promise<PaystackEnvelope<T>> {
    let response: Response;

    try {
      response = await fetch(`${PAYSTACK_API_URL}${path}`, {
        method,
        headers: {
          authorization: `Bearer ${secretKey}`,
          ...(body && { 'content-type': 'application/json' }),
        },
        body: body && JSON.stringify(body),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (error) {
      throw new PaymentProviderError(
        'unavailable',
        `Paystack request failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }

    const envelope = (await response
      .json()
      .catch(() => ({}))) as PaystackEnvelope<T>;
    const message =
      envelope.message ?? `Paystack returned HTTP ${response.status}`;

    // On the webhook routes, 403 is about what the account may do. The key still takes payments.
    const isForbidden =
      response.status === 403 && !path.startsWith(WEBHOOKS_PATH);
    if (response.status === 401 || isForbidden) {
      throw new PaymentProviderError(
        'auth',
        'Paystack rejected the secret key',
      );
    }
    if (response.status === 429 || response.status >= 500) {
      throw new PaymentProviderError('unavailable', message);
    }
    if (!response.ok || envelope.status === false) {
      throw new PaymentProviderError('rejected', message);
    }

    return envelope;
  }
}
