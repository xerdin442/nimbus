import { Suspense } from 'react';
import { Films, Loading } from '@/components/films/films';
import { Header, Page } from '@/components/header';

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <Page>
          <Header />
          <Loading />
        </Page>
      }
    >
      <Films />
    </Suspense>
  );
}
