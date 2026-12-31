import type { Metadata } from 'next';
import { LocationDetails } from '@/components/locations/location-details';

export const metadata: Metadata = { title: 'Location' };

export default async function LocationPage({
  params,
}: PageProps<'/[site]/locations/[locationId]'>) {
  return <LocationDetails id={(await params).locationId} />;
}
