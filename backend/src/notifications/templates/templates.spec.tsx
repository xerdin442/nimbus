import { DAY_MS } from '@src/common/util';
import type { RenderedEmail } from '@src/common/types';
import {
  cancellationEmail,
  confirmationEmail,
  deliveryFailedAlertEmail,
  invitationEmail,
  paymentDeadlineExtendedEmail,
  paymentFailedEmail,
  planDiscontinuedEmail,
  planDiscontinuedEndedEmail,
  planDiscontinuedReminderEmail,
  refundEmail,
  refundFailedAlertEmail,
  type ReservationEmailInput,
  ticketUsageWarningEmail,
} from '.';

const ticket = (
  number: number,
  type: 'standard' | 'vip',
  price: number,
): ReservationEmailInput['tickets'][number] => ({
  rowLabel: 'F',
  number,
  type,
  price,
  code: `CODE${number}`,
  qrUrl: `https://api.example.com/qr/token-${number}`,
});

const reservation: ReservationEmailInput = {
  orgName: 'Lagoon Cinemas',
  code: 'NB7QK2XH',
  livemode: true,
  channel: 'api',
  customerName: 'Tomi',
  movieTitle: 'The Last Ferry',
  screenName: 'Screen 2',
  locationName: 'Yaba',
  startsAt: new Date('2027-01-02T18:30:00Z'),
  timezone: 'Africa/Lagos',
  confirmedAt: new Date('2026-12-25T10:00:00Z'),
  seats: [7, 8, 9].map((number) => ({ rowLabel: 'F', number })),
  tickets: [
    ticket(7, 'standard', 600_000),
    ticket(8, 'standard', 600_000),
    ticket(9, 'vip', 1_200_000),
  ],
  snacks: [],
  total: 2_400_000,
  currency: 'NGN',
};

const billing = {
  orgName: 'Lagoon Cinemas',
  billingUrl: 'https://app.example.com/billing',
};

describe('reservation emails', () => {
  it('gives every ticket its own seat, code and QR code', () => {
    const { html, text } = confirmationEmail(reservation);
    for (const { number, code, qrUrl } of reservation.tickets) {
      expect(html).toContain(`>F${number}<`);
      expect(html).toContain(code);
      expect(html).toContain(`src="${qrUrl}"`);
      expect(text).toContain(`Seat F${number}`);
      expect(text).toContain(code);
    }
  });

  it("shows the cinema's own time and adds the seats up", () => {
    const { html, text } = confirmationEmail(reservation);
    for (const content of [html, text]) {
      expect(content).toContain('Sat, 2 January 2027 at 7:30 pm');
      expect(content).toContain('2 Standard seats');
      expect(content).toContain('1 VIP seat');
      expect(content).toContain('₦24,000');
    }
  });

  it('lists snacks apart from the seats, in the same total', () => {
    const { html, text } = confirmationEmail({
      ...reservation,
      snacks: [{ name: 'Large popcorn', price: 300_000, quantity: 2 }],
      total: 3_000_000,
    });
    for (const content of [html, text]) {
      expect(content).toContain('Snacks');
      expect(content).toContain('2 × Large popcorn');
      expect(content).toContain('₦6,000');
      expect(content).toContain('2 Standard seats');
      expect(content).toContain('₦30,000');
    }
    expect(confirmationEmail(reservation).html).not.toContain('Snacks');
  });

  it('leaves seat prices out when they changed after the sale', () => {
    const { html } = confirmationEmail({ ...reservation, total: 1_800_000 });
    expect(html).toContain('₦18,000');
    expect(html).not.toContain('₦6,000');
    expect(html).not.toContain('2 Standard seats');
  });

  it('marks tickets as tests only in test mode', () => {
    const note = 'not valid at the door';
    expect(confirmationEmail(reservation).html).not.toContain(note);
    const test = confirmationEmail({ ...reservation, livemode: false });
    expect(test.html).toContain(note);
    expect(test.text).toContain(note);
  });

  it('escapes what customers and cinemas type', () => {
    const { html } = confirmationEmail({
      ...reservation,
      customerName: '<img src=x>',
      movieTitle: 'Tom & <b>Jerry</b>',
    });
    expect(html).not.toContain('<img src=x>');
    expect(html).toContain('Tom &amp; &lt;b&gt;Jerry&lt;/b&gt;');
  });

  it('works without a name', () => {
    const unnamed = { ...reservation, customerName: null };
    expect(confirmationEmail(unnamed).text).toContain('You’re booked.');
    expect(cancellationEmail(unnamed).text).toContain('These seats have been');
  });

  it('has no QR codes once the tickets stop working', () => {
    const refunded = refundEmail({
      ...reservation,
      refund: {
        amount: 2_400_000,
        currency: 'NGN',
        reason: 'showtime_cancelled',
      },
    });
    expect(refunded.text).toContain('the showtime was cancelled');
    expect(refunded.html).toContain('₦24,000');
    for (const { html } of [refunded, cancellationEmail(reservation)]) {
      expect(html).not.toContain('/qr/');
      expect(html).toContain('F7, F8, F9');
    }
  });
});

describe('emails from Nimbus', () => {
  it('names the role, the place and the days left to join', () => {
    const invite = (locationNames: string[]) =>
      invitationEmail({
        orgName: 'Lagoon Cinemas',
        inviterName: 'Ada',
        role: 'manager',
        locationNames,
        expiresAt: new Date(Date.now() + 7 * DAY_MS),
        acceptUrl: 'https://app.example.com/invitations/accept?token=abc',
      });
    const { html, text } = invite(['Yaba']);
    expect(html).toContain('Manager');
    expect(text).toContain('7 days to join');
    expect(text).toContain('token=abc');
    expect(invite([]).text).toContain('All locations');
    expect(invite(['Yaba', 'Lekki']).text).toContain('2 locations');
  });

  it('prices the plan, and copes without one', () => {
    const graceEndsAt = new Date(Date.now() + DAY_MS);
    const failed = (plan: Parameters<typeof paymentFailedEmail>[0]['plan']) =>
      paymentFailedEmail({ ...billing, plan, graceEndsAt }).text;
    expect(
      failed({
        name: 'Pro',
        amount: 7_500_000,
        currency: 'NGN',
        interval: 'monthly',
      }),
    ).toContain('Pro\n₦75,000 a month\n1 day to pay');
    expect(failed(null)).toContain('Your plan\n1 day to pay');
  });

  it('says when more time to pay has opened live sales again', () => {
    const extended = (isReopened: boolean) =>
      paymentDeadlineExtendedEmail({
        ...billing,
        plan: null,
        graceEndsAt: new Date(Date.now() + DAY_MS),
        isReopened,
      }).text;
    expect(extended(true)).toContain('Live sales are open again.');
    expect(extended(false)).toContain('to keep live sales open.');
  });
});

describe('pictures and colours', () => {
  it('shows the logo as a picture and holds its colours in Gmail', () => {
    const { html } = paymentFailedEmail({
      ...billing,
      plan: null,
      graceEndsAt: new Date(),
    });
    expect(html).toContain('/email/nimbus.png"');
    expect(html).toContain('u + .body .keep-page {');
  });

  it('links a logo for each social page the cinema has', () => {
    const { html } = confirmationEmail({
      ...reservation,
      branding: {
        logoUrl: null,
        headerImageUrl: null,
        socials: {
          instagram: 'https://instagram.com/lagoon',
          facebook: null,
          twitter: 'https://x.com/lagoon',
          tiktok: null,
        },
      },
    });
    expect(html.match(/\/email\/\w+\.png/g)).toEqual([
      '/email/instagram.png',
      '/email/twitter.png',
    ]);
    expect(html).not.toContain('keep-page');
  });
});

const discontinued = {
  ...billing,
  plan: {
    name: 'Basic monthly 2025',
    amount: 6_000_000,
    currency: 'NGN',
    interval: 'monthly' as const,
  },
  replacement: {
    name: 'Basic monthly',
    amount: 7_500_000,
    currency: 'NGN',
    interval: 'monthly' as const,
  },
  endsAt: new Date(Date.now() + 12 * DAY_MS),
};

describe('every email', () => {
  const emails: Record<string, RenderedEmail> = {
    discontinued: planDiscontinuedEmail(discontinued),
    discontinuedReminder: planDiscontinuedReminderEmail(discontinued),
    discontinuedEnded: planDiscontinuedEndedEmail({
      ...discontinued,
      replacement: null,
    }),
    confirmation: confirmationEmail(reservation),
    cancellation: cancellationEmail(reservation),
    usage: ticketUsageWarningEmail({
      ...billing,
      used: 40_112,
      limit: 50_000,
      hardStop: 60_000,
    }),
    alert: deliveryFailedAlertEmail({
      orgName: 'Lagoon Cinemas',
      failedCount: 2,
      failureReason: 'the provider rejected the API key',
      since: new Date(),
      emailLogUrl: 'https://app.example.com/settings/email-log',
    }),
    refundAlert: refundFailedAlertEmail({
      orgName: 'Lagoon Cinemas',
      reservationCode: 'NB7QK2XH',
      amount: 2_400_000,
      currency: 'NGN',
      reservationsUrl: 'https://app.example.com/reservations',
    }),
  };

  it.each(Object.entries(emails))(
    '%s keeps to what email apps support',
    (_, { html }) => {
      expect(html).toMatch(/^<!DOCTYPE html>/);
      expect(html).not.toMatch(/display:\s*(flex|grid)|<script|<svg|<link/);
      // Gmail cuts an email off after 102 KB.
      expect(Buffer.byteLength(html)).toBeLessThan(100_000);
      expect(html).toMatch(/<!--\[if mso\]><table[^>]*width="480"/);
    },
  );
});
