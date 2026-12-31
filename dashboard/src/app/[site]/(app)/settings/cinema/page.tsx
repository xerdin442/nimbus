import type { Metadata } from 'next';
import { CinemaSettings } from '@/components/settings/cinema';

export const metadata: Metadata = { title: 'Cinema' };

export default function CinemaPage() {
  return <CinemaSettings />;
}
