import { describe, expect, it } from 'vitest';
import {
  bestSeats,
  type PickableSeat,
  pickSeat,
  seatName,
  seatsTogether,
} from './seat-picking';
import type { SeatType } from './types';

const TYPES: Record<string, SeatType> = {
  s: 'standard',
  v: 'vip',
  w: 'wheelchair',
  x: 'standard',
};

/** Draws a room: a letter is a seat, x is taken and a dot is an aisle. */
const room = (...lines: string[]) => ({
  rows: lines.length,
  columns: lines[0].length,
  seats: lines.flatMap((line, gridRow) => {
    let number = 0;
    return [...line].flatMap((cell, gridColumn): PickableSeat[] =>
      cell === '.'
        ? []
        : [
            {
              id: `${gridRow}:${gridColumn}`,
              gridRow,
              gridColumn,
              rowLabel: 'ABCDEFGH'[gridRow],
              number: ++number,
              type: TYPES[cell],
              price: 1000,
              available: cell !== 'x',
            },
          ],
    );
  }),
});
type Room = ReturnType<typeof room>;

const names = (seats: PickableSeat[]) => seats.map(seatName).join(' ');
const seat = ({ seats }: Room, name: string) =>
  seats.find((item) => seatName(item) === name)!;

describe('seatsTogether', () => {
  const hall = room('ssss.sssx', 'ssvvw.sss');

  it('goes right from the seat, and back where the row ends', () => {
    expect(names(seatsTogether(hall.seats, seat(hall, 'A1'), 3))).toBe(
      'A1 A2 A3',
    );
    expect(names(seatsTogether(hall.seats, seat(hall, 'A4'), 3))).toBe(
      'A2 A3 A4',
    );
  });

  it('stops at aisles, taken seats and other types', () => {
    expect(names(seatsTogether(hall.seats, seat(hall, 'A5'), 6))).toBe(
      'A5 A6 A7',
    );
    expect(names(seatsTogether(hall.seats, seat(hall, 'B1'), 6))).toBe('B1 B2');
    expect(seatsTogether(hall.seats, seat(hall, 'A8'), 2)).toEqual([]);
  });

  it('gives wheelchair spaces one at a time', () => {
    const front = room('www');
    expect(names(seatsTogether(front.seats, seat(front, 'A1'), 3))).toBe('A1');
  });
});

describe('pickSeat', () => {
  const hall = room('sssssss', 'sssssss');
  const pick = (picked: PickableSeat[], name: string, party: number) =>
    pickSeat(hall.seats, picked, seat(hall, name), party);

  it('seats the party, lets one go, and fills the place left', () => {
    const three = pick([], 'A2', 3);
    expect(names(three)).toBe('A2 A3 A4');
    const two = pick(three, 'A3', 3);
    expect(names(two)).toBe('A2 A4');
    expect(names(pick(two, 'B6', 3))).toBe('A2 A4 B6');
  });

  it('moves everyone once they all have a seat', () => {
    expect(names(pick(pick([], 'A1', 2), 'B4', 2))).toBe('B4 B5');
  });
});

describe('bestSeats', () => {
  it('picks the middle, towards the back', () => {
    const hall = room('sssssss', 'sssssss', 'sssssss', 'sssssss');
    expect(names(bestSeats(hall, 'standard', 3))).toBe('C3 C4 C5');
  });

  it('keeps to the type and avoids leaving a seat on its own', () => {
    expect(names(bestSeats(room('ssssss', 'svvvvs'), 'vip', 2))).toMatch(
      /^B(2 B3|4 B5)$/,
    );
    expect(names(bestSeats(room('sssss'), 'standard', 2))).not.toBe('A2 A3');
  });

  it('splits a party only when it has to, and stays close', () => {
    expect(names(bestSeats(room('ssxss', 'xxxxx'), 'standard', 3))).toMatch(
      /^(A1 A2 A4|A4 A5 A2)$/,
    );
    expect(bestSeats(room('sx'), 'standard', 4)).toHaveLength(1);
    expect(bestSeats(room('xx'), 'standard', 2)).toEqual([]);
  });
});
