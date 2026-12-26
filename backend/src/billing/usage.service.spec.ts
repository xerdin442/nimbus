import { DAY_MS } from '@src/common/util';
import type { Transaction } from '@src/common/types';
import { organizations, subscriptions, usageCounters } from '@src/db/schema';
import { usagePeriodStart, UsageService } from './usage.service';

const utc = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

describe('usagePeriodStart', () => {
  it('anchors the usage month to the subscription start day', () => {
    expect(
      usagePeriodStart(utc('2026-01-15'), utc('2026-11-20')).toISOString(),
    ).toBe(utc('2026-11-15').toISOString());
  });

  it('keeps the previous month before the anchor day', () => {
    expect(
      usagePeriodStart(utc('2026-01-15'), utc('2026-11-10')).toISOString(),
    ).toBe(utc('2026-10-15').toISOString());
  });

  it('clamps a 31st anchor to the last day of shorter months', () => {
    expect(
      usagePeriodStart(utc('2026-01-31'), utc('2026-03-05')).toISOString(),
    ).toBe(utc('2026-02-28').toISOString());
  });

  it('resets monthly for annual plans too', () => {
    expect(
      usagePeriodStart(utc('2025-06-09'), utc('2026-11-01')).toISOString(),
    ).toBe(utc('2026-10-09').toISOString());
  });
});

describe('UsageService usage month', () => {
  const ctx = { orgId: 'org', livemode: true };

  /** Answers the anchor queries and keeps the counter rows by period, as the database would. */
  const setup = (createdAt: Date) => {
    const state = { startedAt: null as Date | null };
    const counters = new Map<string, number>();
    const rowsOf = (table: unknown) => {
      if (table === organizations) return [{ createdAt }];
      if (table === subscriptions && state.startedAt) {
        return [{ startedAt: state.startedAt }];
      }
      return [];
    };
    const tx = {
      select: () => ({
        from: (table: unknown) => {
          const query = Object.assign(Promise.resolve(rowsOf(table)), {
            where: () => query,
            orderBy: () => query,
            limit: () => query,
          });
          return query;
        },
      }),
      insert: (table: unknown) => ({
        values: (row: { periodStart: Date; value: number }) => ({
          onConflictDoUpdate: () => ({
            returning: async () => {
              expect(table).toBe(usageCounters);
              const key = row.periodStart.toISOString();
              const value = (counters.get(key) ?? 0) + row.value;
              counters.set(key, value);
              return [{ value }];
            },
          }),
        }),
      }),
    } as unknown as Transaction;
    const entitlements = {
      getAll: async () => ({
        'tickets.monthly': 10,
        'tickets.hard_stop_pct': 0,
      }),
    };
    const service = new UsageService(
      {} as never,
      entitlements as never,
      {} as never,
      {} as never,
    );
    return { state, record: () => service.record(tx, ctx, 1) };
  };

  beforeEach(() => {
    jest.useFakeTimers({ now: new Date('2026-11-20T23:30:00.000Z') });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('counts an unsubscribed org across days, from its sign-up day', async () => {
    const { record } = setup(new Date('2026-08-15T14:00:00.000Z'));

    expect(await record()).toMatchObject({
      used: 1,
      periodStart: utc('2026-11-15'),
    });
    jest.setSystemTime(Date.now() + DAY_MS);
    expect(await record()).toMatchObject({
      used: 2,
      periodStart: utc('2026-11-15'),
    });

    jest.setSystemTime(utc('2026-12-15'));
    expect(await record()).toMatchObject({
      used: 1,
      periodStart: utc('2026-12-15'),
    });
  });

  it('starts a new month when an org first subscribes', async () => {
    const { state, record } = setup(utc('2026-08-15'));
    await record();

    state.startedAt = new Date('2026-11-20T10:00:00.000Z');
    expect(await record()).toMatchObject({
      used: 1,
      periodStart: utc('2026-11-20'),
    });
  });
});
