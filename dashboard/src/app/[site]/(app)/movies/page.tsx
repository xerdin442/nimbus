import type { Metadata } from 'next';
import { Movies } from '@/components/movies/movies';

export const metadata: Metadata = { title: 'Movies' };

export default function MoviesPage() {
  return <Movies />;
}
