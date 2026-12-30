import { describe, expect, it } from 'vitest';
import { cinemaStatus, customOnly, laterDate } from './platform-cinemas';
import type { PlanEntitlements, Subscription } from './types';

const subscription = (overrides: Partial<Subscription>) =>
  ({
    status: 'active',
    cancelAtPeriodEnd: false,
    pendingPlanId: null,
    isDiscontinued: false,
    ...overrides,
  }) as Subscription;

describe('cinemaStatus', () => {
  it('tells an ending plan from one that is changing', () => {
    const label = (overrides: Partial<Subscription>) =>
      cinemaStatus(subscription(overrides)).label;
    expect(label({})).toBe('Paid');
    expect(label({ cancelAtPeriodEnd: true })).toBe('Ending');
    expect(label({ isDiscontinued: true })).toBe('Ending');
    expect(label({ cancelAtPeriodEnd: true, pendingPlanId: 'next' })).toBe(
      'Paid',
    );
    expect(cinemaStatus(null).label).toBe('No plan');
  });
});

describe('laterDate', () => {
  const now = Date.parse('2027-01-10T09:00:00Z');

  it('adds to the date they have, or to today once it has passed', () => {
    const from = (graceEndsAt: string | null) =>
      laterDate({ graceEndsAt }, 7, now);
    expect(from('2027-01-12T09:00:00.000Z')).toBe('2027-01-19T09:00:00.000Z');
    expect(from('2027-01-02T09:00:00.000Z')).toBe('2027-01-17T09:00:00.000Z');
    expect(from(null)).toBe('2027-01-17T09:00:00.000Z');
  });
});

describe('customOnly', () => {
  it('keeps what differs from the plan, including features turned off', () => {
    const plan = {
      'locations.max': 10,
      'screens.max': 50,
      'reports.export': true,
    } as PlanEntitlements;
    expect(
      customOnly(
        { ...plan, 'locations.max': 40, 'reports.export': false },
        plan,
      ),
    ).toEqual({ 'locations.max': 40, 'reports.export': false });
  });
});
