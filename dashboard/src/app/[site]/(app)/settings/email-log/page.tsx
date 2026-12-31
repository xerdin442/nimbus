import type { Metadata } from 'next';
import { Suspense } from 'react';
import { EmailLog } from '@/components/settings/email-log';

export const metadata: Metadata = { title: 'Email log' };

export default function EmailLogPage() {
  return (
    <Suspense>
      <EmailLog />
    </Suspense>
  );
}
