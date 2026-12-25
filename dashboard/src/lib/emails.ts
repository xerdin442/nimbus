import type {
  EmailDelivery,
  EmailFailure,
  EmailStatus,
  EmailType,
  MailProvider,
  Social,
} from './types';

export const PROVIDER_NAMES: Record<MailProvider, string> = {
  resend: 'Resend',
  brevo: 'Brevo',
};

export const EMAIL_TYPE_LABELS: Record<EmailType, string> = {
  confirmation: 'Tickets',
  cancellation: 'Cancellation',
  refund: 'Refund',
};

export const EMAIL_STATUS_LABELS: Record<EmailStatus, string> = {
  sent: 'Sent',
  queued: 'Sending',
  failed: 'Failed',
  skipped: 'Not sent',
};

export const EMAIL_FAILURES: Record<EmailFailure, string> = {
  provider_auth: 'Your email provider turned the key down.',
  provider_broken: 'Email wasn’t connected.',
  provider_unavailable: 'Your email provider wasn’t answering.',
  invalid_recipient: 'The address was refused.',
  test_mode: 'Test mode doesn’t email customers.',
  no_longer_relevant: 'The booking had changed by then.',
};

export const SOCIAL_NAMES: Record<Social, string> = {
  instagram: 'Instagram',
  facebook: 'Facebook',
  tiktok: 'TikTok',
  twitter: 'X (Twitter)',
};

/** The API only sends again when the provider was at fault. */
export const canRetryEmail = ({
  status,
  failureReason,
}: Pick<EmailDelivery, 'status' | 'failureReason'>): boolean =>
  status === 'failed' && Boolean(failureReason?.startsWith('provider_'));
