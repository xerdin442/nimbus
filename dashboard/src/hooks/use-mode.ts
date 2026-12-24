'use client';

import { useLayoutEffect } from 'react';
import { flushSync } from 'react-dom';
import { useModeStore } from '@/lib/store';
import type { Mode } from '@/lib/types';

const applyMode = (mode: Mode) => {
  document.documentElement.dataset.mode = mode;
};

/** Lights the page for the current mode while signed in; signed-out pages stay dark. */
export const useModeLighting = () => {
  const mode = useModeStore((state) => state.mode);
  useLayoutEffect(() => {
    applyMode(mode);
    return () => applyMode('live');
  }, [mode]);
};

/** The current mode, and a switch that opens the new lighting across the screen. */
export const useMode = () => {
  const { mode, setMode } = useModeStore();

  const switchMode = (next: Mode) => {
    if (next === mode) return;
    if (!document.startViewTransition) {
      setMode(next);
      return;
    }
    document.startViewTransition(() => flushSync(() => setMode(next)));
  };

  return { mode, switchMode };
};
