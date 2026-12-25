'use client';

import { useEffect } from 'react';

const MESSAGE = 'Leave without saving? Your changes will be lost.';

// A page can hold several forms, and one click should ask once.
const asked = new WeakSet<Event>();

/** Asks before a link, reload or closed tab throws away unsaved work. */
export const useLeaveGuard = (active: boolean) => {
  useEffect(() => {
    if (!active) return;

    const onUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    // Next.js has no way to stop a navigation, so catch the click before its links see it.
    const onClick = (event: MouseEvent) => {
      const link = (event.target as Element).closest?.('a[href]');
      if (!link || event.metaKey || event.ctrlKey || event.shiftKey) return;
      if (link.getAttribute('href')?.startsWith('#')) return;
      if (asked.has(event)) return;
      asked.add(event);
      if (!window.confirm(MESSAGE)) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    };

    window.addEventListener('beforeunload', onUnload);
    window.addEventListener('click', onClick, true);
    return () => {
      window.removeEventListener('beforeunload', onUnload);
      window.removeEventListener('click', onClick, true);
    };
  }, [active]);
};
