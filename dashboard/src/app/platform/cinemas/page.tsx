import { Suspense } from 'react';
import { Cinemas } from '@/components/platform/cinemas';

export default function Page() {
  return (
    <Suspense>
      <Cinemas />
    </Suspense>
  );
}
