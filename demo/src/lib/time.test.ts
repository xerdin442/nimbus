import { expect, it } from 'vitest';
import {
  formatCountdown,
  formatRuntime,
  formatStart,
  upcomingDates,
} from './time';

it('starts the week on the day it is at the cinema', () => {
  const lateInUtc = new Date('2026-12-30T23:30:00Z');
  const dates = upcomingDates('Africa/Lagos', lateInUtc);
  expect(dates).toHaveLength(7);
  expect(dates.slice(0, 2)).toEqual(['2026-12-31', '2027-01-01']);
  expect(upcomingDates('UTC', lateInUtc)[0]).toBe('2026-12-30');
});

it('shows start times where the cinema is', () => {
  expect(formatStart('2026-12-27T18:30:00Z', 'Africa/Lagos')).toBe(
    'Sun 27 Dec, 7:30\u00a0pm',
  );
});

it('writes runtimes in hours and minutes', () => {
  expect(formatRuntime(151)).toBe('2h 31m');
  expect(formatRuntime(120)).toBe('2h');
  expect(formatRuntime(45)).toBe('45m');
});

it('counts down to zero and no further', () => {
  expect(formatCountdown(545_000)).toBe('9:05');
  expect(formatCountdown(-1)).toBe('0:00');
});
