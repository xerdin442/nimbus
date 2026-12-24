import type { RenderedEmail } from '@src/common/types';
import { escapeHtml, layout } from './shared';

export * from './shared';
export * from './reservation';
export * from './alerts';
export * from './billing';

export const invitationEmail = (input: {
  orgName: string;
  inviterName: string;
  role: string;
  acceptUrl: string;
}): RenderedEmail => {
  const org = escapeHtml(input.orgName);
  const inviter = escapeHtml(input.inviterName);
  const url = escapeHtml(input.acceptUrl);

  return {
    subject: `You've been invited to ${input.orgName} on Nimbus`,
    html: layout(
      `<p>${inviter} invited you to join <strong>${org}</strong> on Nimbus as a ${escapeHtml(input.role)}.</p>
       <p><a href="${url}">Accept the invitation</a></p>
       <p>This link expires in 7 days.</p>`,
    ),
    text: `${input.inviterName} invited you to join ${input.orgName} on Nimbus as a ${input.role}.\n\nAccept the invitation: ${input.acceptUrl}\n\nThis link expires in 7 days.`,
  };
};

export const mailConnectionTestEmail = (input: {
  orgName: string;
  provider: string;
}): RenderedEmail => ({
  subject: `Nimbus: ${input.provider} is connected for ${input.orgName}`,
  html: layout(
    `<p>This is a test email from Nimbus. <strong>${escapeHtml(input.provider)}</strong> is now connected for <strong>${escapeHtml(input.orgName)}</strong>, and booking emails will be sent through it.</p>`,
  ),
  text: `This is a test email from Nimbus. ${input.provider} is now connected for ${input.orgName}, and booking emails will be sent through it.`,
});

export const emailVerificationEmail = (input: {
  name: string;
  verifyUrl: string;
}): RenderedEmail => ({
  subject: 'Verify your email for Nimbus',
  html: layout(
    `<p>Hi ${escapeHtml(input.name)},</p>
     <p>Confirm this is your email address to finish setting up your Nimbus account: <a href="${escapeHtml(input.verifyUrl)}">verify my email</a>.</p>
     <p>This link expires in 24 hours and works once. If you didn't sign up for Nimbus, ignore this email.</p>`,
  ),
  text: `Hi ${input.name},\n\nConfirm this is your email address to finish setting up your Nimbus account: ${input.verifyUrl}\n\nThis link expires in 24 hours and works once. If you didn't sign up for Nimbus, ignore this email.`,
});

export const passwordResetEmail = (input: {
  name: string;
  resetUrl: string;
}): RenderedEmail => ({
  subject: 'Reset your Nimbus password',
  html: layout(
    `<p>Hi ${escapeHtml(input.name)},</p>
     <p>Someone asked to reset the password for your Nimbus account. If it was you, <a href="${escapeHtml(input.resetUrl)}">choose a new password</a>.</p>
     <p>This link expires in 1 hour and works once. If you didn't ask for this, ignore this email; your password won't change.</p>`,
  ),
  text: `Hi ${input.name},\n\nSomeone asked to reset the password for your Nimbus account. If it was you, choose a new password: ${input.resetUrl}\n\nThis link expires in 1 hour and works once. If you didn't ask for this, ignore this email; your password won't change.`,
});
