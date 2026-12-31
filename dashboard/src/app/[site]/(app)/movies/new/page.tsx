import type { Metadata } from 'next';
import { NewMovie } from '@/components/movies/movie-form';

export const metadata: Metadata = { title: 'Add a movie' };

export default function NewMoviePage() {
  return <NewMovie />;
}
