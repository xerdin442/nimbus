import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Mode } from './types';

interface ModeState {
  mode: Mode;
  setMode: (mode: Mode) => void;
}

/** Which data the dashboard shows. Remembered per browser; live until switched. */
export const useModeStore = create<ModeState>()(
  persist(
    (set) => ({
      mode: 'live',
      setMode: (mode) => set({ mode }),
    }),
    { name: 'nimbus-mode' },
  ),
);
