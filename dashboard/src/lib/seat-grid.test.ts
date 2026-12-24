import { describe, expect, it } from 'vitest';
import {
  cellsBetween,
  countSeats,
  emptyGrid,
  gridFromTemplate,
  inferSkippedLetters,
  paintCells,
  parseLetters,
  resizeGrid,
  rowLabel,
  rowLabels,
  seatNumber,
  TEMPLATES,
} from './seat-grid';

// The same cases as the API's seat-grid.spec.ts.
it.each([
  [0, 'A'],
  [8, 'J'],
  [13, 'P'],
  [14, 'R'],
  [22, 'Z'],
  [23, 'AA'],
  [46, 'BA'],
])('labels row %i as %s', (index, label) => {
  expect(rowLabel(index)).toBe(label);
});

it('labels rows with the full alphabet when nothing is skipped', () => {
  expect([8, 25, 26, 52].map((index) => rowLabel(index, []))).toEqual([
    'I',
    'Z',
    'AA',
    'BA',
  ]);
});

it('leaves empty rows and aisles out of the labels', () => {
  const grid = paintCells(
    emptyGrid(3, 4),
    [
      { row: 0, column: 0 },
      { row: 0, column: 1 },
      { row: 0, column: 3 },
      { row: 2, column: 2 },
    ],
    'standard',
  );
  expect(rowLabels(grid)).toEqual(['A', null, 'B']);
  expect(seatNumber(grid[0], 3)).toBe(3);
  expect(countSeats(grid).standard).toBe(4);
});

describe('paintCells', () => {
  it('copies only the rows it changes', () => {
    const grid = emptyGrid(2, 2);
    const next = paintCells(grid, [{ row: 1, column: 0 }], 'vip');

    expect(next[1]).toEqual(['vip', null]);
    expect(next[0]).toBe(grid[0]);
    expect(grid[1][0]).toBeNull();
  });

  it('returns the same grid when nothing changes or the cell is outside', () => {
    const grid = emptyGrid(2, 2);
    expect(paintCells(grid, [{ row: 0, column: 0 }], null)).toBe(grid);
    expect(paintCells(grid, [{ row: 9, column: -1 }], 'vip')).toBe(grid);
  });
});

it('fills the cells a fast drag jumped over', () => {
  expect(cellsBetween({ row: 0, column: 0 }, { row: 1, column: 3 })).toEqual([
    { row: 0, column: 0 },
    { row: 0, column: 1 },
    { row: 1, column: 2 },
    { row: 1, column: 3 },
  ]);
});

it('keeps seats that still fit when resizing', () => {
  const grid = paintCells(emptyGrid(2, 2), [{ row: 1, column: 1 }], 'couple');
  expect(resizeGrid(grid, 3, 3)[1][1]).toBe('couple');
  expect(countSeats(resizeGrid(grid, 1, 2)).couple).toBe(0);
});

describe('inferSkippedLetters', () => {
  const labels = (count: number, skipped?: string[]) =>
    Array.from({ length: count }, (_, index) => rowLabel(index, skipped));

  it.each([[['I', 'O', 'Q']], [[]], [['B', 'E']]])(
    'finds the letters %j were skipped',
    (skipped) => {
      expect(inferSkippedLetters(labels(30, skipped))).toEqual(skipped);
    },
  );

  it('keeps the default for letters the rows never reach', () => {
    expect(inferSkippedLetters(labels(4))).toEqual(['I', 'O', 'Q']);
    expect(inferSkippedLetters(labels(9, []))).toEqual(['O', 'Q']);
  });
});

it('reads letters however they are separated', () => {
  expect(parseLetters('i, o-Q o 1')).toEqual(['I', 'O', 'Q']);
});

it('has templates that fit their own size', () => {
  for (const template of TEMPLATES) {
    const grid = gridFromTemplate(template);
    expect([grid.length, grid[0].length]).toEqual([
      template.rows,
      template.columns,
    ]);
  }
});
