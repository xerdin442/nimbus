import type { Metadata } from 'next';
import { ScreenDetails } from '@/components/screens/screen-details';

export const metadata: Metadata = { title: 'Screen' };

export default async function ScreenPage({
  params,
}: PageProps<'/[site]/locations/[locationId]/screens/[screenId]'>) {
  return <ScreenDetails id={(await params).screenId} />;
}
