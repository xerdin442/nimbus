'use client';

import NextLink from 'next/link';
import { useIsDemo } from '@/components/site-provider';
import { demoHref, isDocs } from '@/lib/demo';

/** A link inside the dashboard. In the demo, it stays in the demo. */
export function Link({
  href,
  ...props
}: Omit<React.ComponentProps<typeof NextLink>, 'href'> & { href: string }) {
  const isDemo = useIsDemo();
  // The docs aren't part of the demo, so they open as a fresh page.
  if (isDemo && isDocs(href)) return <a href={href} {...props} />;
  return <NextLink href={isDemo ? demoHref(href) : href} {...props} />;
}
