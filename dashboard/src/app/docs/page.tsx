import type { Metadata } from 'next';
import { Docs } from '@/components/docs/docs';

export const metadata: Metadata = {
  title: 'API docs',
  description: 'Sell your cinema’s tickets on your own website with Nimbus.',
};

export default function DocsPage() {
  return <Docs />;
}
