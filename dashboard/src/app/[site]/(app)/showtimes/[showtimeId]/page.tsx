import type { Metadata } from 'next';
import { ShowtimeDetails } from '@/components/showtimes/showtime-details';

export const metadata: Metadata = { title: 'Showtime' };

export default async function ShowtimePage({
  params,
}: PageProps<'/[site]/showtimes/[showtimeId]'>) {
  return <ShowtimeDetails id={(await params).showtimeId} />;
}
