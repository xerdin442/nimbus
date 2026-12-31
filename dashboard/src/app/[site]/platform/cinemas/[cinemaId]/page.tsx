import { CinemaDetails } from '@/components/platform/cinema-details';

export default async function Page({
  params,
}: PageProps<'/[site]/platform/cinemas/[cinemaId]'>) {
  return <CinemaDetails id={(await params).cinemaId} />;
}
