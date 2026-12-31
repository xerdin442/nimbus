import type { Metadata } from 'next';
import { MovieDetails } from '@/components/movies/movie-details';

export const metadata: Metadata = { title: 'Movie' };

export default async function MoviePage({
  params,
}: PageProps<'/[site]/movies/[movieId]'>) {
  return <MovieDetails id={(await params).movieId} />;
}
