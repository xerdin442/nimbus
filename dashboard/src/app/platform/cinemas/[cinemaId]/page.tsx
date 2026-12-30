import { CinemaDetails } from '@/components/platform/cinema-details';

export default async function Page({
  params,
}: PageProps<'/platform/cinemas/[cinemaId]'>) {
  return <CinemaDetails id={(await params).cinemaId} />;
}
