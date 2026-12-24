'use client';

import { useReducer } from 'react';
import type { SeatGrid } from '@/lib/seat-grid';

const HISTORY_LIMIT = 100;

interface EditorState {
  grid: SeatGrid | null;
  past: (SeatGrid | null)[];
  future: (SeatGrid | null)[];
}

type Action =
  /** `continues` joins the change to the last one, so a whole drag undoes at once. */
  | {
      type: 'change';
      update: (grid: SeatGrid | null) => SeatGrid | null;
      continues?: boolean;
    }
  | { type: 'undo' }
  | { type: 'redo' };

const reducer = (state: EditorState, action: Action): EditorState => {
  const { grid, past, future } = state;
  switch (action.type) {
    case 'change': {
      const next = action.update(grid);
      if (next === grid) return state;
      return {
        grid: next,
        past: action.continues ? past : [...past, grid].slice(-HISTORY_LIMIT),
        future: [],
      };
    }
    case 'undo':
      return past.length
        ? {
            grid: past[past.length - 1],
            past: past.slice(0, -1),
            future: [grid, ...future],
          }
        : state;
    case 'redo':
      return future.length
        ? { grid: future[0], past: [...past, grid], future: future.slice(1) }
        : state;
  }
};

/** The grid being drawn, with undo and redo. Null until a size is chosen. */
export const useLayoutEditor = (initial: SeatGrid | null) => {
  const [{ grid, past, future }, dispatch] = useReducer(reducer, {
    grid: initial,
    past: [],
    future: [],
  });

  return {
    grid,
    canUndo: past.length > 0,
    canRedo: future.length > 0,
    change: (
      update: (grid: SeatGrid | null) => SeatGrid | null,
      continues = false,
    ) => dispatch({ type: 'change', update, continues }),
    undo: () => dispatch({ type: 'undo' }),
    redo: () => dispatch({ type: 'redo' }),
  };
};
