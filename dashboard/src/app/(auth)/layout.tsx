import { Suspense } from 'react';
import { ScreeningRoom } from '@/components/auth/screen';

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <ScreeningRoom>
      <Suspense fallback={<div className="min-h-96" />}>{children}</Suspense>
    </ScreeningRoom>
  );
}
