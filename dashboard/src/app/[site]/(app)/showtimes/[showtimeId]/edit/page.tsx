import type { Metadata } from 'next';
import { EditShowtime } from '@/components/showtimes/showtime-form';

export const metadata: Metadata = { title: 'Edit showtime' };

export default async function EditShowtimePage({
  params,
}: PageProps<'/[site]/showtimes/[showtimeId]/edit'>) {
  return <EditShowtime id={(await params).showtimeId} />;
}
