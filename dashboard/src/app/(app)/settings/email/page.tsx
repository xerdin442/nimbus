import type { Metadata } from 'next';
import { EmailSettings } from '@/components/settings/email';

export const metadata: Metadata = { title: 'Email' };

export default function EmailPage() {
  return <EmailSettings />;
}
