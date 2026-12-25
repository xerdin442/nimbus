import type { RenderedEmail } from '@src/common/types';
import type { MailConfig, Role } from '@src/db/schema/types';
import { daysUntil, formatDay } from './format';
import { nimbusEmail } from './nimbus';
import { pluralize } from '@src/common/util';

const ROLE_NAMES: Record<Role, string> = {
  owner: 'Owner',
  manager: 'Manager',
  staff: 'Staff',
};

const PROVIDER_NAMES: Record<MailConfig['provider'], string> = {
  resend: 'Resend',
  brevo: 'Brevo',
};

export const invitationEmail = (input: {
  orgName: string;
  inviterName: string;
  role: Role;
  /** Empty for every location. */
  locationNames: string[];
  expiresAt: Date;
  acceptUrl: string;
}): RenderedEmail => {
  const { orgName, inviterName, role, locationNames, expiresAt } = input;
  const days = daysUntil(expiresAt);

  return nimbusEmail({
    subject: `You've been invited to ${orgName} on Nimbus`,
    title: `${inviterName} invited you to ${orgName}.`,
    intro: 'Join the team to help run the cinema on Nimbus.',
    pass: {
      label: 'You’ll join as',
      value: ROLE_NAMES[role],
      note:
        locationNames.length > 1
          ? `${locationNames.length} locations`
          : (locationNames[0] ?? 'All locations'),
      stub: { value: String(days), label: `${pluralize('day', days)} to join` },
    },
    action: { label: `Join ${orgName}`, url: input.acceptUrl },
    footnote: `This link works until ${formatDay(expiresAt)}. If you weren’t expecting it, you can ignore this email.`,
  });
};

export const mailConnectionTestEmail = (input: {
  orgName: string;
  provider: MailConfig['provider'];
}): RenderedEmail => {
  const provider = PROVIDER_NAMES[input.provider];
  return nimbusEmail({
    subject: `Nimbus: ${provider} is connected for ${input.orgName}`,
    title: 'Your emails are connected.',
    intro: `This test came through ${provider}. Booking emails from ${input.orgName} will be sent the same way.`,
    pass: { label: 'Sending with', value: provider, isInline: true },
    footnote: `Sent because ${provider} was connected in the settings for ${input.orgName}.`,
  });
};

export const emailVerificationEmail = (input: {
  name: string;
  verifyUrl: string;
}): RenderedEmail =>
  nimbusEmail({
    subject: 'Verify your email for Nimbus',
    title: `Confirm your email, ${input.name}.`,
    intro: 'This finishes setting up your Nimbus account.',
    action: { label: 'Confirm my email', url: input.verifyUrl },
    footnote:
      'This link works once, for 24 hours. If you didn’t sign up for Nimbus, you can ignore this email.',
  });

export const passwordResetEmail = (input: {
  name: string;
  resetUrl: string;
}): RenderedEmail =>
  nimbusEmail({
    subject: 'Reset your Nimbus password',
    title: 'Choose a new password.',
    intro: `Hi ${input.name}, someone asked to reset the password for your Nimbus account.`,
    action: { label: 'Choose a new password', url: input.resetUrl },
    footnote:
      'This link works once, for an hour. If it wasn’t you, ignore this email and your password stays the same.',
  });
