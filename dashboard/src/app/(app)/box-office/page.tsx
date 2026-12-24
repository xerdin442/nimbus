import type { Metadata } from 'next';
import { Suspense } from 'react';
import { BoxOffice } from '@/components/box-office/box-office';

export const metadata: Metadata = { title: 'Box office' };

export default function BoxOfficePage() {
  return (
    <Suspense>
      <BoxOffice />
    </Suspense>
  );
}
