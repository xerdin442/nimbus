import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Showtimes } from '@/components/showtimes/showtimes';

export const metadata: Metadata = { title: 'Showtimes' };

export default function ShowtimesPage() {
  return (
    <Suspense>
      <Showtimes />
    </Suspense>
  );
}
