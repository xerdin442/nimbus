import { SEAT_TYPES, type SeatLayout, type SeatType } from './types';

export const MAX_ROWS = 50;
export const MAX_COLUMNS = 60;

/** Easily misread as 1, 0 and O on tickets and row signs. The API skips them by default too. */
export const DEFAULT_SKIPPED_LETTERS = ['I', 'O', 'Q'];
const ALPHABET = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];

/** The editor's grid, row by row. Null is an aisle or gap. */
export type SeatGrid = (SeatType | null)[][];

export const emptyGrid = (rows: number, columns: number): SeatGrid =>
  Array.from({ length: rows }, () =>
    Array<SeatType | null>(columns).fill(null),
  );

export const gridFromLayout = ({
  rows,
  columns,
  seats,
}: Pick<SeatLayout, 'rows' | 'columns' | 'seats'>): SeatGrid => {
  const grid = emptyGrid(rows, columns);
  for (const { gridRow, gridColumn, type } of seats) {
    grid[gridRow][gridColumn] = type;
  }
  return grid;
};

export const seatsFromGrid = (grid: SeatGrid) =>
  grid.flatMap((cells, row) =>
    cells.flatMap((type, column) => (type ? [{ row, column, type }] : [])),
  );

/** Keeps the top-left corner. New cells start empty, and cells that no longer fit are dropped. */
export const resizeGrid = (
  grid: SeatGrid,
  rows: number,
  columns: number,
): SeatGrid =>
  Array.from({ length: rows }, (_, row) =>
    Array.from({ length: columns }, (_, column) => grid[row]?.[column] ?? null),
  );

export interface Cell {
  row: number;
  column: number;
}

/** Returns the same grid when nothing changes, and untouched rows keep their identity. */
export const paintCells = (
  grid: SeatGrid,
  cells: Cell[],
  type: SeatType | null,
): SeatGrid => {
  const changed = cells.filter(
    ({ row, column }) =>
      grid[row]?.[column] !== undefined && grid[row][column] !== type,
  );
  if (!changed.length) return grid;

  const next = [...grid];
  for (const { row, column } of changed) {
    if (next[row] === grid[row]) next[row] = [...grid[row]];
    next[row][column] = type;
  }
  return next;
};

/** Every cell a straight drag passes through, so a fast one leaves no holes. */
export const cellsBetween = (from: Cell, to: Cell): Cell[] => {
  const steps = Math.max(
    Math.abs(to.row - from.row),
    Math.abs(to.column - from.column),
    1,
  );
  return Array.from({ length: steps + 1 }, (_, step) => ({
    row: Math.round(from.row + ((to.row - from.row) * step) / steps),
    column: Math.round(
      from.column + ((to.column - from.column) * step) / steps,
    ),
  }));
};

export const countSeats = (grid: SeatGrid): Record<SeatType, number> => {
  const counts = Object.fromEntries(
    SEAT_TYPES.map((type) => [type, 0]),
  ) as Record<SeatType, number>;
  for (const type of grid.flat()) if (type) counts[type] += 1;
  return counts;
};

/** 0 → A, 8 → J, 22 → Z, 23 → AA with the default skips. Must match the API's labels. */
export const rowLabel = (
  index: number,
  skipped: string[] = DEFAULT_SKIPPED_LETTERS,
): string => {
  const letters = ALPHABET.filter((letter) => !skipped.includes(letter));
  let label = '';
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / letters.length)) {
    label = letters[(n - 1) % letters.length] + label;
  }
  return label;
};

/** A label for each row, or null for rows without seats, which don't use up a letter. */
export const rowLabels = (
  grid: SeatGrid,
  skipped?: string[],
): (string | null)[] => {
  let index = 0;
  return grid.map((cells) =>
    cells.some(Boolean) ? rowLabel(index++, skipped) : null,
  );
};

/** Seat numbers count from the left and don't count aisles. */
export const seatNumber = (cells: SeatGrid[number], column: number): number =>
  cells.slice(0, column + 1).filter(Boolean).length;

/**
 * The letters a saved layout skipped. The API doesn't store them, so without this, saving again
 * would rename its rows. Letters past the last row can't be known, and keep the default.
 */
export const inferSkippedLetters = (labels: string[]): string[] => {
  const used = new Set(labels.filter((label) => label.length === 1));
  const last = labels.some((label) => label.length > 1)
    ? ALPHABET.length - 1
    : Math.max(-1, ...[...used].map((letter) => ALPHABET.indexOf(letter)));

  return ALPHABET.filter((letter, index) =>
    index <= last
      ? !used.has(letter)
      : DEFAULT_SKIPPED_LETTERS.includes(letter),
  );
};

/** "i, o q" → I, O, Q */
export const parseLetters = (value: string): string[] =>
  [...new Set(value.toUpperCase().match(/[A-Z]/g))].slice(0, 20);

export interface LayoutTemplate {
  name: string;
  rows: number;
  columns: number;
  /** Columns left empty from front to back. */
  aisles: number[];
  vipRows: number;
}

export const TEMPLATES: LayoutTemplate[] = [
  { name: 'Small', rows: 6, columns: 11, aisles: [5], vipRows: 0 },
  { name: 'Medium', rows: 10, columns: 18, aisles: [4, 13], vipRows: 2 },
  { name: 'Large', rows: 14, columns: 26, aisles: [6, 19], vipRows: 3 },
];

export const gridFromTemplate = ({
  rows,
  columns,
  aisles,
  vipRows,
}: LayoutTemplate): SeatGrid =>
  Array.from({ length: rows }, (_, row) =>
    Array.from({ length: columns }, (_, column) =>
      aisles.includes(column)
        ? null
        : row >= rows - vipRows
          ? 'vip'
          : 'standard',
    ),
  );
