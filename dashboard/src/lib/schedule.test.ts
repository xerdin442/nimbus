import { describe, expect, it } from 'vitest';
import { formatMoney, parsePrice } from './money';
import {
  addDays,
  boardFor,
  findClash,
  localDate,
  nextFreeStart,
  scheduleFor,
  weekOf,
  zonedTime,
} from './schedule';

const settings = { adsMinutes: 15, cleanupMinutes: 15 };
const at = (time: string, minutes = 90) =>
  scheduleFor(zonedTime('Africa/Lagos', '2026-12-25', time), minutes, settings);

describe('schedule', () => {
  it('turns a location’s clock into a moment, whoever is asking', () => {
    const moment = (zone: string, date: string, time: string) =>
      zonedTime(zone, date, time).toISOString();
    expect(moment('Africa/Lagos', '2026-12-25', '00:30')).toBe(
      '2026-12-24T23:30:00.000Z',
    );
    // The clocks go forward at 01:00 and back at 02:00 on these days.
    expect(moment('Europe/London', '2026-03-29', '19:00')).toBe(
      '2026-03-29T18:00:00.000Z',
    );
    expect(moment('Europe/London', '2026-10-25', '00:30')).toBe(
      '2026-10-24T23:30:00.000Z',
    );
    expect(moment('America/New_York', '2026-11-01', '12:00')).toBe(
      '2026-11-01T17:00:00.000Z',
    );
    expect(localDate('Africa/Lagos', new Date('2026-12-24T23:30:00Z'))).toBe(
      '2026-12-25',
    );
  });

  it('counts days across months and years', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(weekOf('2026-12-27')[0]).toBe('2026-12-21');
    expect(weekOf('2026-12-28')[0]).toBe('2026-12-28');
  });

  it('finds clashes, cleanup included, and the next free start', () => {
    const others = [at('10:00'), at('12:00')];
    expect(findClash(at('11:55'), others)).toBe(others[0]);
    expect(findClash(at('14:00'), others)).toBeUndefined();
    expect(nextFreeStart(at('10:30'), others).toISOString()).toBe(
      at('14:00').startsAt,
    );
  });

  it('stretches the board for late showings', () => {
    const day = (showings: ReturnType<typeof at>[]) =>
      boardFor('Africa/Lagos', '2026-12-25', showings);
    expect(day([]).hours).toHaveLength(15);
    expect(day([at('23:00')]).hours).toHaveLength(16);
    expect(day([]).position(at('16:30').startsAt)).toBe(50);
  });

  it('reads and writes prices', () => {
    expect(formatMoney(350_000, 'NGN')).toBe('₦3,500');
    expect(formatMoney(1_250, 'USD')).toBe('$12.50');
    expect(
      ['3,500', '12.5', '0', '', '-1', '1.234', '99999999999'].map(parsePrice),
    ).toEqual([350_000, 1_250, 0, null, null, null, null]);
  });
});
