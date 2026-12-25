import { hash } from '@/lib/movies';
import {
  type EmailDelivery,
  type EmailPreview,
  type EmailType,
  type WebhookEvent,
} from '@/lib/types';
import { notFound, organizationOf, type SignedInContext } from './context';
import { entitlementsOf } from './billing';
import { emailHtml } from './email-html';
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

export const previewEmail = (
  context: SignedInContext,
  id: string,
): EmailPreview => {
  const found = sentEmails(context).find(({ email }) => email.id === id);
  if (!found) throw notFound('Email');
  const { reservation, showtime } = found.occurrence;
  const organization = organizationOf(context);
  const { movies, screens, locations } = context.data;

  return emailHtml({
    type: found.email.type,
    cinema: organization.name,
    reservation,
    movieTitle: movies.find(({ id }) => id === showtime.movieId)!.title,
    startsAt: showtime.startsAt,
    screenName: screens.find(({ id }) => id === showtime.screenId)!.name,
    location: locations.find(({ id }) => id === showtime.locationId)!,
    branding: entitlementsOf(organization)['email.branding']
      ? organization.settings
      : null,
  });
};
