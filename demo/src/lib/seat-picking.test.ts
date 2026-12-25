import { describe, expect, it } from 'vitest';
import { pickSeat, seatName } from './seat-picking';
import type { Seat, SeatType } from './types';

/** One row from letters: S standard, V VIP, W wheelchair, x taken, and a dot for an aisle. */
const row = (letters: string): Seat[] =>
  [...letters].flatMap((letter, gridColumn) =>
    letter === '.'
      ? []
      : [
          {
            id: String(gridColumn),
            gridRow: 0,
            gridColumn,
            rowLabel: 'A',
            number: gridColumn + 1,
            type: ({ V: 'vip', W: 'wheelchair' }[letter] ??
              'standard') as SeatType,
            price: 1000,
            available: letter !== 'x',
          },
        ],
  );
const pick = (
  letters: string,
  tapped: number,
  party: number,
  picked: number[] = [],
) => {
  const seats = row(letters);
  const at = (column: number) =>
    seats.find(({ gridColumn }) => gridColumn === column)!;
  return pickSeat(seats, picked.map(at), at(tapped), party).map(({ id }) => id);
};

describe('pickSeat', () => {
  it('seats the whole party from the tapped seat', () => {
    expect(pick('SSSS', 1, 2)).toEqual(['1', '2']);
  });

  it('goes left where the row ends', () => {
    expect(pick('SSSS', 3, 3)).toEqual(['1', '2', '3']);
  });

  it('stops at aisles, taken seats and other seat types', () => {
    expect(pick('SS.SS', 1, 3)).toEqual(['0', '1']);
    expect(pick('SSxS', 1, 3)).toEqual(['0', '1']);
    expect(pick('SSVV', 1, 3)).toEqual(['0', '1']);
  });

  it('gives one wheelchair space at a time', () => {
    expect(pick('WWSS', 0, 2)).toEqual(['0']);
  });

  it('lets a picked seat go, then fills only the place left', () => {
    expect(pick('SSSS', 1, 2, [0, 1])).toEqual(['0']);
    expect(pick('SSSS', 3, 2, [0])).toEqual(['0', '3']);
  });

  it('moves everyone once the party is seated', () => {
    expect(pick('SSSS', 2, 2, [0, 1])).toEqual(['2', '3']);
  });

  it('ignores taken seats', () => {
    expect(pick('SxS', 1, 2, [0])).toEqual(['0']);
  });
});

it('names seats by row and number', () => {
  expect(seatName({ rowLabel: 'F', number: 4 })).toBe('F4');
});
