import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Menu } from '@/components/concessions/menu';

export const metadata: Metadata = { title: 'Menu' };

export default function MenuPage() {
  return (
    <Suspense>
      <Menu />
    </Suspense>
  );
}
