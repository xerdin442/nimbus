import type { Metadata } from 'next';
import { EditMovie } from '@/components/movies/movie-form';

export const metadata: Metadata = { title: 'Edit movie' };

export default async function EditMoviePage({
  params,
}: PageProps<'/[site]/movies/[movieId]/edit'>) {
  return <EditMovie id={(await params).movieId} />;
}
