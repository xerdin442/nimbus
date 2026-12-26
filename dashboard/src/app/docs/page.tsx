import type { Metadata } from 'next';
import { Docs } from '@/components/docs/docs';

export const metadata: Metadata = {
  title: 'API docs',
  description:
    'Your website is the box office. Nimbus runs everything behind it.',
};

export default function DocsPage() {
  return <Docs />;
}
