import type { RenderedEmail } from '@src/common/types';
import { nimbusEmail } from './nimbus';

/** Never put the code in the subject: it would show on a locked phone. */
export const platformSignInCodeEmail = (input: {
  code: string;
}): RenderedEmail =>
  nimbusEmail({
    subject: 'Your Nimbus platform sign-in code',
    title: 'Here’s your sign-in code.',
    intro: 'Enter it on the page where you asked for it.',
    pass: {
      value: input.code,
      stub: { value: '10', label: 'minutes to use it' },
    },
    footnote:
      'It works once. If you didn’t ask for it, someone typed your email on the platform page. Don’t share the code with anyone.',
  });

export const platformInvitationEmail = (input: {
  email: string;
  signInUrl: string;
}): RenderedEmail =>
  nimbusEmail({
    subject: 'You’ve been invited to run Nimbus',
    title: 'Join the team behind Nimbus.',
    intro: `You’ve been invited to the platform, where the Nimbus team looks after every cinema. Sign in with ${input.email} and we’ll send you a code. There’s no password to set.`,
    pass: {
      label: 'You’ll join as',
      value: 'Admin',
      stub: { value: '24', label: 'hours to join' },
    },
    action: { label: 'Open the platform', url: input.signInUrl },
    footnote:
      'If you weren’t expecting this, you can ignore it and the invitation will run out.',
  });
