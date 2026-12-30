import { describe, expect, it } from 'vitest';
import { paymentTitle } from './platform-payments';

describe('paymentTitle', () => {
  const title = (eventType: string, amount: number | null = null) =>
    paymentTitle({ eventType, amount, currency: amount ? 'NGN' : null });

  it('leads with the money when some came in', () => {
    expect(title('charge.success', 7_500_000)).toBe('₦75,000 received');
    expect(title('charge.success')).toBe('Payment received');
    expect(title('invoice.payment_failed', 7_500_000)).toBe(
      'Renewal payment failed',
    );
    expect(title('something.new')).toBe('something.new');
  });
});
