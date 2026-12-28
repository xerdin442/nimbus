import type { Metadata } from 'next';
import { Platform } from '@/components/platform/platform';

export const metadata: Metadata = {
  title: 'Platform',
  robots: { index: false, follow: false },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <Platform>{children}</Platform>;
}
