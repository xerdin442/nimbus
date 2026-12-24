import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Reservations } from '@/components/reservations/reservations';

export const metadata: Metadata = { title: 'Reservations' };

export default function ReservationsPage() {
  return (
    <Suspense>
      <Reservations />
    </Suspense>
  );
}
