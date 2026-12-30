import type { RenderedEmail } from '@src/common/types';
import type { Plan } from '@src/db/schema/types';
import { pluralize } from '@src/common/util';
import { daysUntil, formatDay, formatMoney, formatNumber } from './format';
import { nimbusEmail, notificationsFootnote } from './nimbus';

type EmailPlan = Pick<Plan, 'name' | 'amount' | 'currency' | 'interval'>;

interface BillingEmailInput {
  orgName: string;
  plan: EmailPlan | null;
  billingUrl: string;
}

const INTERVALS: Partial<Record<Plan['interval'], string>> = {
  monthly: 'a month',
  annually: 'a year',
};

const footnote = (orgName: string) => `Sent to the owner of ${orgName}.`;

const priceOf = (plan: EmailPlan | null) =>
  plan?.amount && plan.currency
    ? `${formatMoney(plan.amount, plan.currency)} ${INTERVALS[plan.interval] ?? ''}`.trim()
    : undefined;

const planPass = (plan: EmailPlan | null) => ({
  value: plan?.name ?? 'Your plan',
  note: priceOf(plan),
});

const daysStub = (date: Date, purpose: string) => {
  const days = daysUntil(date);
  return { value: String(days), label: `${pluralize('day', days)} ${purpose}` };
};

export const subscriptionActiveEmail = (
  input: BillingEmailInput & { nextPaymentDate: Date | null },
): RenderedEmail =>
  nimbusEmail({
    subject: `Nimbus: Your ${input.plan?.name ?? 'Nimbus'} subscription is active`,
    title: 'Your plan is active.',
    intro: input.nextPaymentDate
      ? `${input.orgName} can sell live tickets. Your plan renews on ${formatDay(input.nextPaymentDate)}.`
      : `${input.orgName} can sell live tickets.`,
    pass: planPass(input.plan),
    action: { label: 'See your plan', url: input.billingUrl },
    footnote: footnote(input.orgName),
  });

export const renewalReminderEmail = (
  input: BillingEmailInput & { nextPaymentDate: Date },
): RenderedEmail =>
  nimbusEmail({
    subject: `Nimbus: Upcoming renewal for ${input.orgName}`,
    title: 'Your plan renews soon.',
    intro: `We’ll charge your card on ${formatDay(input.nextPaymentDate)}. There’s nothing you need to do.`,
    pass: {
      ...planPass(input.plan),
      stub: daysStub(input.nextPaymentDate, 'left'),
    },
    action: { label: 'See your plan', url: input.billingUrl },
    footnote: footnote(input.orgName),
  });

export const paymentFailedEmail = (
  input: BillingEmailInput & { graceEndsAt: Date },
): RenderedEmail =>
  nimbusEmail({
    subject: `Nimbus: Payment failed for ${input.orgName}`,
    title: 'Your last payment didn’t go through.',
    intro: `Pay by ${formatDay(input.graceEndsAt)} to keep live sales open. Until then, everything keeps working.`,
    pass: {
      ...planPass(input.plan),
      stub: daysStub(input.graceEndsAt, 'to pay'),
    },
    action: { label: 'Pay now', url: input.billingUrl },
    footnote: footnote(input.orgName),
  });

export const paymentDeadlineExtendedEmail = (
  input: BillingEmailInput & {
    graceEndsAt: Date;
    /** Live sales had stopped. */
    isReopened: boolean;
  },
): RenderedEmail =>
  nimbusEmail({
    subject: `Nimbus: More time to pay for ${input.orgName}`,
    title: 'You have more time to pay.',
    intro: input.isReopened
      ? `Live sales are open again. Pay by ${formatDay(input.graceEndsAt)} to keep them open.`
      : `Pay by ${formatDay(input.graceEndsAt)} to keep live sales open. Until then, everything keeps working.`,
    pass: {
      ...planPass(input.plan),
      stub: daysStub(input.graceEndsAt, 'to pay'),
    },
    action: { label: 'Pay now', url: input.billingUrl },
    footnote: footnote(input.orgName),
  });

export const subscriptionSuspendedEmail = (
  input: BillingEmailInput,
): RenderedEmail =>
  nimbusEmail({
    subject: `Nimbus: ${input.orgName} subscription suspended`,
    title: 'Live sales are off.',
    intro:
      'We couldn’t take your payment in time. Tickets you’ve sold still work at the door, and live sales open again as soon as you pay.',
    pass: planPass(input.plan),
    action: { label: 'Pay now', url: input.billingUrl },
    footnote: footnote(input.orgName),
  });

export const subscriptionCancelledEmail = (
  input: BillingEmailInput,
): RenderedEmail =>
  nimbusEmail({
    subject: `Nimbus: ${input.orgName} subscription cancelled`,
    title: 'Your plan has ended.',
    intro:
      'Live sales have stopped, but tickets you’ve sold still work at the door. You can choose a plan again at any time.',
    action: { label: 'Choose a plan', url: input.billingUrl },
    footnote: footnote(input.orgName),
  });

export const subscriptionCancellationScheduledEmail = (
  input: BillingEmailInput & { accessUntil: Date },
): RenderedEmail =>
  nimbusEmail({
    subject: `Nimbus: ${input.orgName} subscription will end`,
    title: 'Your plan won’t renew.',
    intro: `It keeps working until ${formatDay(input.accessUntil)}. After that, live sales stop but tickets you’ve sold still work at the door.`,
    pass: {
      ...planPass(input.plan),
      stub: daysStub(input.accessUntil, 'left'),
    },
    action: { label: 'See your plan', url: input.billingUrl },
    footnote: footnote(input.orgName),
  });

interface DiscontinuedEmailInput extends BillingEmailInput {
  plan: EmailPlan;
  /** The plan on sale in its place, if there is one. */
  replacement: EmailPlan | null;
}

const switchAction = ({ replacement, billingUrl }: DiscontinuedEmailInput) => ({
  label: replacement ? 'Switch to current plan' : 'See plans',
  url: billingUrl,
});

/** "Switch to the current plan, ₦75,000 a month," */
const switchTo = ({ replacement }: DiscontinuedEmailInput) => {
  if (!replacement) return 'Choose another plan';
  const price = priceOf(replacement);
  return `Switch to the current plan${price ? `, ${price},` : ''}`;
};

export const planDiscontinuedEmail = (
  input: DiscontinuedEmailInput & { endsAt: Date },
): RenderedEmail =>
  nimbusEmail({
    subject: `Nimbus: ${input.plan.name} has been discontinued`,
    title: 'Your plan has been discontinued.',
    intro: `${input.orgName} can keep using it until ${formatDay(input.endsAt)}, and it won’t renew. ${switchTo(input)} to keep live sales open after that.`,
    pass: {
      ...planPass(input.plan),
      stub: daysStub(input.endsAt, 'left'),
    },
    action: switchAction(input),
    footnote: footnote(input.orgName),
  });

export const planDiscontinuedReminderEmail = (
  input: DiscontinuedEmailInput & { endsAt: Date },
): RenderedEmail =>
  nimbusEmail({
    subject: `Nimbus: ${input.orgName}’s plan ends soon`,
    title: 'Your plan ends soon.',
    intro: `It has been discontinued, so it won’t renew on ${formatDay(input.endsAt)}. ${switchTo(input)} to keep live sales open.`,
    pass: {
      ...planPass(input.plan),
      stub: daysStub(input.endsAt, 'left'),
    },
    action: switchAction(input),
    footnote: footnote(input.orgName),
  });

export const planDiscontinuedEndedEmail = (
  input: DiscontinuedEmailInput,
): RenderedEmail =>
  nimbusEmail({
    subject: `Nimbus: Live sales are off for ${input.orgName}`,
    title: 'Live sales are off.',
    intro: `${input.plan.name} has been discontinued, and your time on it has ended. ${switchTo(input)} to open live sales again. Tickets you’ve sold still work at the door.`,
    action: switchAction(input),
    footnote: footnote(input.orgName),
  });

export const cardExpiringEmail = (
  input: Omit<BillingEmailInput, 'plan'>,
): RenderedEmail =>
  nimbusEmail({
    subject: `Nimbus: Payment method expiring for ${input.orgName}`,
    title: 'Your card is about to expire.',
    intro: 'Change it before your next payment so your plan keeps renewing.',
    action: { label: 'Change card', url: input.billingUrl },
    footnote: footnote(input.orgName),
  });

interface TicketUsageInput {
  orgName: string;
  used: number;
  limit: number;
  hardStop: number;
  billingUrl: string;
}

const usagePass = ({ used, limit }: TicketUsageInput) => ({
  value: formatNumber(used),
  note: `of ${formatNumber(limit)} live tickets this month`,
  stub: {
    value: `${Math.floor((used / limit) * 100)}%`,
    label: 'of your limit',
  },
});

export const ticketUsageWarningEmail = (
  input: TicketUsageInput,
): RenderedEmail =>
  nimbusEmail({
    subject: `Nimbus: ${input.orgName} is close to its ticket limit`,
    title: 'You’re close to your ticket limit.',
    intro: `If you exceed your limit, sales continue until you reach ${formatNumber(input.hardStop)} tickets. A bigger plan raises it.`,
    pass: usagePass(input),
    action: { label: 'See plans', url: input.billingUrl },
    footnote: notificationsFootnote(input.orgName),
  });

export const ticketUsageOverEmail = (input: TicketUsageInput): RenderedEmail =>
  nimbusEmail({
    subject: `Nimbus: ${input.orgName} has reached its ticket limit`,
    title: 'You’ve reached your ticket limit.',
    intro: `Live sales continue until you reach ${formatNumber(input.hardStop)} tickets, then stop until the count starts again. A bigger plan keeps them open.`,
    pass: usagePass(input),
    action: { label: 'See plans', url: input.billingUrl },
    footnote: notificationsFootnote(input.orgName),
  });
