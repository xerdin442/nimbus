import type { RenderedEmail } from '@src/common/types';
import { pluralize } from '@src/common/util';
import { formatDay, formatMoney, formatNumber } from './format';
import { nimbusEmail, notificationsFootnote } from './nimbus';

/** Alert to `organizations.notification_email`: emails are failing permanently. */
export const deliveryFailedAlertEmail = (input: {
  orgName: string;
  failedCount: number;
  failureReason: string;
  since: Date;
  emailLogUrl: string;
}): RenderedEmail =>
  nimbusEmail({
    subject: `Nimbus: Customer emails are failing for ${input.orgName}`,
    title: 'Some customers aren’t getting their emails.',
    intro: `The reason we have: ${input.failureReason}. Check your email provider, then send the failed emails again.`,
    pass: {
      value: formatNumber(input.failedCount),
      note: `${pluralize('email', input.failedCount)} failed since ${formatDay(input.since)}`,
    },
    action: { label: 'Open the email log', url: input.emailLogUrl },
    footnote: notificationsFootnote(input.orgName),
  });

/** Alert to `organizations.notification_email`: a refund could not be completed. */
export const refundFailedAlertEmail = (input: {
  orgName: string;
  reservationCode: string;
  amount: number;
  currency: string;
  reservationsUrl: string;
}): RenderedEmail =>
  nimbusEmail({
    subject: `Nimbus: Refund failed for ${input.orgName}`,
    title: 'A refund didn’t go through.',
    intro:
      'The customer hasn’t got their money back. Check your payment provider, then try the refund again from the reservation.',
    pass: {
      label: 'Not refunded',
      value: formatMoney(input.amount, input.currency),
      note: `Reservation ${input.reservationCode}`,
    },
    action: { label: 'Open reservations', url: input.reservationsUrl },
    footnote: notificationsFootnote(input.orgName),
  });
