import type { Metadata } from 'next';
import { Suspense } from 'react';
import { NewShowtime } from '@/components/showtimes/showtime-form';

export const metadata: Metadata = { title: 'Add a showtime' };

export default function NewShowtimePage() {
  return (
    <Suspense>
      <NewShowtime />
    </Suspense>
  );
}
