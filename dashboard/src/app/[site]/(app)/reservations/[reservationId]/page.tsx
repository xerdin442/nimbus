import type { Metadata } from 'next';
import { ReservationDetails } from '@/components/reservations/reservation-details';

export const metadata: Metadata = { title: 'Reservation' };

export default async function ReservationPage({
  params,
}: PageProps<'/[site]/reservations/[reservationId]'>) {
  return <ReservationDetails id={(await params).reservationId} />;
}
