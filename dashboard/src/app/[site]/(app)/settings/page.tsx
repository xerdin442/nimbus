import type { Metadata } from 'next';
import { FirstSection } from '@/components/settings/settings-frame';

export const metadata: Metadata = { title: 'Settings' };

export default function SettingsPage() {
  return <FirstSection />;
}
