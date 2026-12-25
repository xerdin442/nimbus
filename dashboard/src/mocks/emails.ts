import { formatMoney } from '@/lib/money';
import { hash } from '@/lib/movies';
import { REFUND_REASONS } from '@/lib/reservations';
import { formatMoment } from '@/lib/schedule';
import {
  type EmailDelivery,
  type EmailPreview,
  type EmailType,
  SOCIALS,
  type WebhookEvent,
} from '@/lib/types';
import { notFound, organizationOf, type SignedInContext } from './context';
import { entitlementsOf } from './billing';
import { type Occurrence, recentOccurrences } from './occurrences';

const SENDING_MS = 2500;

const TYPES: Partial<Record<WebhookEvent, EmailType>> = {
  'reservation.confirmed': 'confirmation',
  'reservation.cancelled': 'cancellation',
  'reservation.refunded': 'refund',
};

type Outcome = Pick<EmailDelivery, 'status' | 'failureReason'>;
const SENT: Outcome = { status: 'sent', failureReason: null };

interface Sent {
  email: EmailDelivery;
  occurrence: Occurrence;
}

const outcomeOf = (id: string, retriedAt?: string): Outcome => {
  if (retriedAt) {
    return Date.now() - Date.parse(retriedAt) < SENDING_MS
      ? { status: 'queued', failureReason: null }
      : SENT;
  }
  const chance = hash(`email ${id}`) % 200;
  if (chance < 3) {
    return { status: 'failed', failureReason: 'provider_unavailable' };
  }
  if (chance < 5) {
    return { status: 'failed', failureReason: 'invalid_recipient' };
  }
  return SENT;
};

/** Emails to people who booked online, newest first. */
const sentEmails = (context: SignedInContext): Sent[] => {
  const { testEmailsSince, notificationEmail } = organizationOf(context);

  return recentOccurrences(context).flatMap((occurrence) => {
    const { event, at, reservation } = occurrence;
    const type = TYPES[event];
    if (!type || !reservation.customerEmail || reservation.channel !== 'api') {
      return [];
    }
    const id = `${type}~${reservation.id}`;
    const isSkipped =
      context.mode === 'test' && !(testEmailsSince && at >= testEmailsSince);
    const outcome: Outcome = isSkipped
      ? { status: 'skipped', failureReason: 'test_mode' }
      : context.mode === 'test'
        ? SENT
        : outcomeOf(id, context.data.emailRetries[id]);
    const email = {
      id,
      reservationId: reservation.id,
      type,
      to:
        context.mode === 'test' && !isSkipped
          ? notificationEmail
          : reservation.customerEmail,
      ...outcome,
      sentAt: outcome.status === 'sent' ? at : null,
      createdAt: at,
    };
    return [{ email, occurrence }];
  });
};

export const emailsFor = (context: SignedInContext): EmailDelivery[] =>
  sentEmails(context).map(({ email }) => email);

export const canRetry = ({ status, failureReason }: EmailDelivery) =>
  status === 'failed' && failureReason === 'provider_unavailable';

const escape = (text: string) =>
  text.replace(/[&<>"]/g, (letter) => `&#${letter.charCodeAt(0)};`);

/** The API's templates, near enough. */
export const previewEmail = (
  context: SignedInContext,
  id: string,
): EmailPreview => {
  const found = sentEmails(context).find(({ email }) => email.id === id);
  if (!found) throw notFound('Email');
  const { email, occurrence } = found;
  const { reservation, showtime } = occurrence;
  const organization = organizationOf(context);
  const { name, settings } = organization;
  const movie = context.data.movies.find(({ id }) => id === showtime.movieId)!;
  const screen = context.data.screens.find(
    ({ id }) => id === showtime.screenId,
  )!;
  const location = context.data.locations.find(
    ({ id }) => id === showtime.locationId,
  )!;

  const money = formatMoney(reservation.total, reservation.currency);
  const tickets = reservation.tickets
    .map(
      ({ code, seat }) =>
        `<li>Seat ${seat.rowLabel}${seat.number}, code <strong>${code}</strong></li>`,
    )
    .join('');
  const showing = `<p><strong>${escape(movie.title)}</strong>, ${formatMoment(location.timezone, showtime.startsAt)}<br>${escape(screen.name)}, ${escape(location.name)}</p>`;
  const code = `<p>Reservation code: <strong>${reservation.code}</strong></p>`;
  const content: Record<EmailType, { subject: string; body: string }> = {
    confirmation: {
      subject: `Your tickets for ${movie.title}`,
      body: `<p>Your booking is confirmed. Your tickets are attached as QR codes, one image per ticket.</p>${showing}<ul>${tickets}</ul>${code}<p>Total ${money}. Show the QR images at the door.</p>`,
    },
    cancellation: {
      subject: 'Your reservation was cancelled',
      body: `<p>Your reservation was cancelled and the seats were released.</p>${showing}${code}`,
    },
    refund: {
      subject: `Refund for ${movie.title}`,
      body: `<p>${money} is on its way back to you. ${REFUND_REASONS[reservation.refund?.reason ?? 'requested']}.</p>${showing}${code}`,
    },
  };

  const isBranded = entitlementsOf(organization)['email.branding'];
  const links = SOCIALS.flatMap((social) =>
    settings[social]
      ? [
          `<a href="${escape(settings[social])}" style="color:#111">${social}</a>`,
        ]
      : [],
  ).join(' &nbsp; ');
  const header =
    isBranded && settings.emailHeaderImage
      ? `<img src="${settings.emailHeaderImage}" alt="" style="display:block;width:100%;max-height:240px;object-fit:cover;border-radius:6px">`
      : '';
  const logo =
    isBranded && settings.companyLogo
      ? `<img src="${settings.companyLogo}" alt="${escape(name)}" style="display:block;max-width:160px;max-height:48px;margin:16px 0">`
      : `<p style="font-weight:600">${escape(name)}</p>`;
  const { subject, body } = content[email.type];

  return {
    subject: `${name}: ${subject}`,
    html: `<!doctype html><html><body style="font-family:system-ui,sans-serif;line-height:1.5;color:#111">${header}${logo}<p>Hi ${escape(reservation.customerName!)},</p>${body}${isBranded && links ? `<hr style="border:none;border-top:1px solid #e5e7eb"><p style="font-size:12px">${links}</p>` : ''}</body></html>`,
  };
};
