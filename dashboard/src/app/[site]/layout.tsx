import { SiteProvider } from '@/components/site-provider';
import { SITES } from '@/lib/demo';

export const generateStaticParams = () => SITES.map((site) => ({ site }));

export default async function SiteLayout({
  params,
  children,
}: LayoutProps<'/[site]'>) {
  return (
    <SiteProvider isDemo={(await params).site === 'demo'}>
      {children}
    </SiteProvider>
  );
}
