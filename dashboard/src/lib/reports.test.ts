import { describe, expect, it } from 'vitest';
import {
  axisTicks,
  formatRange,
  percentChange,
  periodsIn,
  rangeBefore,
  rangeFrom,
} from './reports';

const TODAY = '2026-12-25';
const day = (date: string, netRevenue: number, snacks = 0) => ({
  date,
  netRevenue,
  ticketsSold: 1,
  reservations: 1,
  revenue: netRevenue,
  refunds: 0,
  concessions: { orders: 1, revenue: snacks, refunds: 0, netRevenue: snacks },
});

describe('rangeFrom', () => {
  const range = (query: string) => rangeFrom(new URLSearchParams(query), TODAY);

  it('counts days back from today, today included', () => {
    expect(range('days=7')).toEqual({
      startDate: '2026-12-19',
      endDate: TODAY,
      days: 7,
    });
  });

  it('keeps to two dates that make sense, and falls back to 30 days', () => {
    expect(range('from=2026-11-01&to=2026-11-30').days).toBeNull();
    for (const query of [
      '',
      'days=12',
      'from=2026-11-30&to=2026-11-01',
      'from=2026-13-01&to=2026-12-01',
      'from=2026-11-01',
    ]) {
      expect(range(query)).toMatchObject({ startDate: '2026-11-26', days: 30 });
    }
  });
});

it('compares with the same number of days just before', () => {
  expect(rangeBefore({ startDate: '2026-12-19', endDate: TODAY })).toEqual({
    startDate: '2026-12-12',
    endDate: '2026-12-18',
  });
  expect(percentChange(112, 100)).toBe(12);
  expect(percentChange(80, 100)).toBe(-20);
  expect(percentChange(80, 0)).toBeNull();
});

describe('periodsIn', () => {
  it('fills in days with no showings', () => {
    const { unit, periods } = periodsIn(
      { startDate: '2026-12-23', endDate: TODAY },
      [day('2026-12-23', 500), day(TODAY, 200, 50)],
    );
    expect(unit).toBe('day');
    expect(periods.map((period) => period.income)).toEqual([500, 0, 250]);
    expect(periods.map((period) => period.snacks)).toEqual([0, 0, 50]);
  });

  it('adds up weeks, then months, cut to the range', () => {
    const range = { startDate: '2026-07-01', endDate: '2026-12-25' };
    const weeks = periodsIn(range, [
      day('2026-07-01', 100),
      day('2026-07-05', 50),
      day('2026-07-06', 7),
    ]);
    expect(weeks.unit).toBe('week');
    expect(weeks.periods[0]).toMatchObject({
      endDate: '2026-07-05',
      income: 150,
      ticketsSold: 2,
    });
    expect(weeks.periods[1].income).toBe(7);
    expect(weeks.periods.at(-1)).toMatchObject({
      startDate: '2026-12-21',
      endDate: '2026-12-25',
    });

    const months = periodsIn({ ...range, startDate: '2025-02-10' }, []);
    expect(months.unit).toBe('month');
    expect(months.periods[0].endDate).toBe('2025-02-28');
    expect(months.periods).toHaveLength(23);
  });
});

it('marks the axis with round numbers that reach the highest value', () => {
  expect(axisTicks(87)).toEqual([0, 20, 40, 60, 80, 100]);
  expect(axisTicks(1_340_000)).toEqual([0, 500_000, 1_000_000, 1_500_000]);
  expect(axisTicks(3)).toEqual([0, 1, 2, 3]);
  expect(axisTicks(0)).toEqual([0, 1]);
});

it('writes a range as briefly as it can', () => {
  const range = (startDate: string, endDate: string) =>
    formatRange({ startDate, endDate }, TODAY);
  expect(range(TODAY, TODAY)).toBe('Fri 25 Dec');
  expect(range('2026-12-14', '2026-12-20')).toBe('14 to 20 Dec');
  expect(range('2026-11-26', TODAY)).toBe('26 Nov to 25 Dec');
  expect(range('2025-11-26', '2025-12-02')).toBe('26 Nov to 2 Dec 2025');
  expect(range('2025-12-29', '2026-01-04')).toBe('29 Dec 2025 to 4 Jan 2026');
});
