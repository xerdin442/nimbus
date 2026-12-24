import { describe, expect, it } from 'vitest';
import { setupSteps } from './setup-steps';
import type { ApiKey, ConfigStatus } from './types';

const org = (
  test: ConfigStatus | null,
  live: ConfigStatus | null,
  mail: ConfigStatus | null,
  isVerified = false,
) => ({
  verification: {
    isVerified,
    verifiedAt: null,
    paymentConfig: { test, live },
    mailConfig: mail,
  },
});
const key = (revokedAt: string | null = null) => ({ revokedAt }) as ApiKey;
const statuses = (steps: ReturnType<typeof setupSteps>) => [
  steps.test.map((step) => step.status),
  steps.live.map((step) => step.status),
];

describe('setupSteps', () => {
  it('locks live keys until the organization is verified and subscribed', () => {
    const none = { test: [], live: [] };
    const verified = org(null, 'verified', 'verified', true);

    expect(statuses(setupSteps(org(null, null, null), none, null))).toEqual([
      ['todo', 'todo'],
      ['todo', 'todo', 'todo', 'locked'],
    ]);
    expect(statuses(setupSteps(verified, none, null))[1]).toEqual([
      'done',
      'done',
      'todo',
      'locked',
    ]);
    expect(statuses(setupSteps(verified, none, 'active'))[1]).toEqual([
      'done',
      'done',
      'done',
      'todo',
    ]);
  });

  it('asks for a reconnect when a provider rejects its key, and keeps live keys done', () => {
    expect(
      statuses(
        setupSteps(
          org('verified', 'broken', 'verified', true),
          {
            test: [key()],
            live: [key()],
          },
          'active',
        ),
      ),
    ).toEqual([
      ['done', 'done'],
      ['broken', 'done', 'done', 'done'],
    ]);
  });

  it('ignores revoked keys', () => {
    expect(
      setupSteps(
        org(null, null, null),
        {
          test: [key('2026-12-01T00:00:00Z')],
          live: [],
        },
        null,
      ).test[1].status,
    ).toBe('todo');
  });
});
