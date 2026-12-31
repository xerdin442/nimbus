'use client';

import {
  usePathname as useNextPathname,
  useRouter as useNextRouter,
} from 'next/navigation';
import { useMemo } from 'react';
import { useIsDemo } from '@/components/site-provider';
import { demoHref, withoutSite } from '@/lib/demo';

/** Next's router for the dashboard's own paths. In the demo, it stays in the demo. */
export const useRouter = () => {
  const { push, replace } = useNextRouter();
  const isDemo = useIsDemo();

  return useMemo(() => {
    const to = (href: string) => (isDemo ? demoHref(href) : href);
    return {
      push: (href: string) => push(to(href)),
      replace: (href: string) => replace(to(href)),
    };
  }, [push, replace, isDemo]);
};

/** The current path, without the demo's prefix. */
export const usePathname = () => withoutSite(useNextPathname());
