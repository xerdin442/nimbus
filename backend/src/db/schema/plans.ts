import { sql } from 'drizzle-orm';
import {
  boolean,
  char,
  check,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import type { Entitlements } from '@src/common/types';
import { id, timestamps } from './columns';
import { planIntervalEnum, planTierEnum } from './enums';
import { organizations } from './organizations';

/**
 * A Paystack plan registered in Nimbus. Global table: no RLS. `key` is Nimbus's stable
 * identifier (e.g. `basic_monthly`). Platform admins set `planCode`, and PlanSyncService copies the
 * price from Paystack.
 */
export const plans = pgTable(
  'plans',
  {
    id: id(),
    key: text('key').notNull().unique(),
    planCode: text('plan_code').unique(),
    name: text('name').notNull(),
    tier: planTierEnum('tier').notNull(),
    interval: planIntervalEnum('interval').notNull(),
    /** The only cinema that can see or buy an Enterprise plan. Null on every other tier. */
    organizationId: uuid('organization_id').references(() => organizations.id, {
      onDelete: 'cascade',
    }),
    // On sale when both of these are true, hidden when it's only active, and retired when it's neither.
    isPublic: boolean('is_public').notNull().default(true),
    isActive: boolean('is_active').notNull().default(true),
    retiredAt: timestamp('retired_at', { withTimezone: true }),
    /** Default entitlements for subscribers; per-org overrides are merged over these. */
    entitlements: jsonb('entitlements')
      .$type<Partial<Entitlements>>()
      .notNull(),
    /** Mirrored from Paystack for display; the provider remains the source of truth. */
    amount: integer('amount'),
    currency: char('currency', { length: 3 }),
    /**
     * Annual plans only: what paying for the year takes off twelve monthly payments, where 1 is
     * 100%. For display. The price charged is the one on the Paystack plan.
     */
    discount: numeric('discount', { precision: 4, scale: 3, mode: 'number' }),
    syncedAt: timestamp('synced_at', { withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    index('plans_tier_interval_idx').on(table.tier, table.interval),
    uniqueIndex('plans_one_on_sale')
      .on(table.tier, table.interval)
      .where(
        sql`${table.isPublic} AND ${table.isActive} AND ${table.organizationId} IS NULL`,
      ),
    uniqueIndex('plans_one_on_sale_per_cinema')
      .on(table.organizationId, table.interval)
      .where(
        sql`${table.isPublic} AND ${table.isActive} AND ${table.organizationId} IS NOT NULL`,
      ),
    check(
      'plans_enterprise_cinema_check',
      sql`(${table.tier} = 'enterprise') = (${table.organizationId} IS NOT NULL)`,
    ),
    check(
      'plans_discount_check',
      sql`${table.discount} IS NULL OR (${table.interval} = 'annually' AND ${table.discount} > 0 AND ${table.discount} <= 1)`,
    ),
  ],
);
