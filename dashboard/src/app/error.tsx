'use client';

import { FullPageNotice } from '@/components/shared/notice';

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <FullPageNotice
      title="The reel snapped"
      action={{ label: 'Try again', onClick: reset }}
    >
      This page hit an error. Your data is safe.
    </FullPageNotice>
  );
}
