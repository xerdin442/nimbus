import { describe, expect, it } from 'vitest';
import { describeLog, isInvited, isStranger } from './platform';
import type { PlatformAdmin, PlatformLog } from './types';

const ME = 'me@nimbus.example';
const log = (overrides: Partial<PlatformLog>): PlatformLog => ({
  id: '1',
  action: 'admin.invited',
  actorEmail: ME,
  target: 'tunde@nimbus.example',
  details: null,
  createdAt: '2027-01-02T10:00:00Z',
  ...overrides,
});
const admin = (overrides: Partial<PlatformAdmin>): PlatformAdmin => ({
  id: '1',
  email: 'tunde@nimbus.example',
  isSuperAdmin: false,
  isBlocked: false,
  blockedAt: null,
  inviteExpiresAt: null,
  joinedAt: null,
  lastSignInAt: null,
  createdAt: '2027-01-02T10:00:00Z',
  ...overrides,
});

describe('describeLog', () => {
  it('says "you" for the reader, whichever side they are on', () => {
    expect(describeLog(log({}), ME)).toBe('You invited tunde@nimbus.example');
    expect(
      describeLog(log({ actorEmail: 'ada@nimbus.example', target: ME }), ME),
    ).toBe('ada@nimbus.example invited you');
    expect(
      describeLog(
        log({ action: 'admin.blocked', actorEmail: null, target: ME }),
        ME,
      ),
    ).toBe('You were blocked after three wrong codes');
  });

  it('explains a removal nobody made by hand', () => {
    expect(
      describeLog(log({ action: 'admin.removed', actorEmail: null }), ME),
    ).toBe('tunde@nimbus.example lost access when the super admin changed');
  });

  it('gives the new value of a discount or code', () => {
    const plan = (overrides: Partial<PlatformLog>) =>
      describeLog(log({ target: 'Pro annual', ...overrides }), ME);
    expect(
      plan({
        action: 'plan.discount_changed',
        details: { from: null, to: 0.15 },
      }),
    ).toBe('You set the discount on Pro annual to 15%');
    expect(
      plan({
        action: 'plan.discount_changed',
        details: { from: 0.15, to: null },
      }),
    ).toBe('You took the discount off Pro annual');
    expect(
      plan({
        action: 'plan.code_changed',
        details: { from: null, to: 'PLN_a' },
      }),
    ).toBe('You connected Pro annual to PLN_a');
  });

  it('gives the reason for new limits, and the new date to pay by', () => {
    const cinema = (overrides: Partial<PlatformLog>) =>
      describeLog(log({ target: 'Lagoon Pictures', ...overrides }), ME);
    expect(
      cinema({
        action: 'cinema.limits_changed',
        details: { reason: 'Festival week' },
      }),
    ).toBe('You changed Lagoon Pictures’s limits: Festival week');
    expect(
      cinema({
        action: 'cinema.payment_deadline_extended',
        details: { from: null, to: '2027-01-12T09:00:00Z' },
      }),
    ).toBe('You gave Lagoon Pictures until 12 January 2027 to pay');
    expect(
      cinema({ action: 'payment.matched', details: { from: 'a@b.example' } }),
    ).toBe('You matched a@b.example to Lagoon Pictures');
  });
});

describe('who is who', () => {
  const inviteExpiresAt = '2027-01-03T10:00:00Z';

  it('tells invitations from strangers who kept guessing', () => {
    expect(isInvited(admin({ inviteExpiresAt }))).toBe(true);
    expect(isStranger(admin({ inviteExpiresAt, isBlocked: true }))).toBe(false);
    expect(isStranger(admin({ isBlocked: true }))).toBe(true);
  });

  it('never counts the super admin as either before their first sign-in', () => {
    const superAdmin = admin({ isSuperAdmin: true });
    expect(isInvited(superAdmin)).toBe(false);
    expect(isStranger(superAdmin)).toBe(false);
  });
});
