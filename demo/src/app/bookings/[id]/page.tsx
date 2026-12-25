import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ReservationPage } from '@/components/booking/reservation';

export const metadata: Metadata = {
  title: 'Your tickets',
  // The link opens the tickets, so it shouldn't be found or passed on.
  robots: { index: false },
  referrer: 'no-referrer',
};

export default async function BookingPage({
  params,
}: PageProps<'/bookings/[id]'>) {
  const { id } = await params;
  return (
    <Suspense>
      <ReservationPage id={id} />
    </Suspense>
  );
}
