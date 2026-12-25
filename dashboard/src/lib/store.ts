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

interface CounterState {
  locationId: string | null;
  setLocationId: (locationId: string) => void;
  isMuted: boolean;
  setMuted: (isMuted: boolean) => void;
}

/** Where this browser sells and scans, so staff don't pick it every time, and whether scans are heard. */
export const useCounterStore = create<CounterState>()(
  persist(
    (set) => ({
      locationId: null,
      setLocationId: (locationId) => set({ locationId }),
      isMuted: false,
      setMuted: (isMuted) => set({ isMuted }),
    }),
    { name: 'nimbus-counter' },
  ),
);
