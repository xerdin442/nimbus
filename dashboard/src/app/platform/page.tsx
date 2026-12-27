import type { Metadata } from 'next';
import { Platform } from '@/components/platform/platform';

export const metadata: Metadata = {
  title: 'Platform',
  robots: { index: false, follow: false },
};

export default function Page() {
  return <Platform />;
}
