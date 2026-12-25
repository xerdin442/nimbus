import type { Metadata } from 'next';
import { Booking } from '@/components/booking/booking';

export const metadata: Metadata = { title: 'Pick your seats' };

export default async function ShowtimePage({
  params,
}: PageProps<'/showtimes/[id]'>) {
  return <Booking showtimeId={(await params).id} />;
}
