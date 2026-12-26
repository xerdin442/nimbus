import type { SeatType } from '@src/db/schema/types';
import { pickParties } from './parties';

const row = (gridRow: number, cells: (SeatType | null)[]) =>
  cells.flatMap((type, gridColumn) =>
    type ? [{ id: `${gridRow}:${gridColumn}`, gridRow, gridColumn, type }] : [],
  );
const standard = Array<SeatType>(6).fill('standard');
const seats = [
  ...row(0, [...standard, null, ...standard]),
  ...row(1, ['couple', 'couple', 'couple', 'couple', 'vip', 'wheelchair']),
];

describe('pickParties', () => {
  it('sells no seat twice', () => {
    const ids = pickParties(seats, 1).flat();
    expect(ids).toHaveLength(seats.length);
    expect(new Set(ids).size).toBe(seats.length);
  });

  it('keeps each party side by side in one kind of seat', () => {
    const byId = new Map(seats.map((seat) => [seat.id, seat]));
    for (const party of pickParties(seats, 1)) {
      const [first, ...others] = party.map((id) => byId.get(id)!);
      expect(party.length).toBeLessThanOrEqual(4);
      others.forEach((seat, index) =>
        expect(seat).toMatchObject({
          gridRow: first.gridRow,
          gridColumn: first.gridColumn + index + 1,
          type: first.type,
        }),
      );
    }
  });

  it('stops at about the share asked for', () => {
    const sold = pickParties(seats, 0.5).flat().length;
    expect(sold).toBeGreaterThanOrEqual(9);
    expect(sold).toBeLessThan(13);
    expect(pickParties(seats, 0)).toEqual([]);
  });
});
