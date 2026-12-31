'use client';

import { createContext, useContext, useEffect } from 'react';
import { isDemo } from '@/lib/demo';

const DemoContext = createContext(false);

export const useIsDemo = () => useContext(DemoContext);

/** For the demo's own notes and shortcuts. */
export function DemoOnly({ children }: { children: React.ReactNode }) {
  return useIsDemo() ? children : null;
}

const startedInDemo = isDemo();

export function SiteProvider({
  isDemo: isDemoPage,
  children,
}: {
  isDemo: boolean;
  children: React.ReactNode;
}) {
  // Crossing over takes a fresh page, so sample data and a real session never mix.
  const isCrossing =
    typeof window !== 'undefined' && isDemoPage !== startedInDemo;

  useEffect(() => {
    if (isCrossing) window.location.reload();
  }, [isCrossing]);

  return (
    <DemoContext value={isDemoPage}>{isCrossing ? null : children}</DemoContext>
  );
}
