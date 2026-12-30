import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';
import { PUBLIC_PLANS } from '@src/entitlements/entitlements.constants';

/** Owner-role pool for the test database: migrates and resets it (bypasses RLS). */
export const createOwnerPool = () =>
  new Pool({ connectionString: process.env.TEST_MIGRATION_DATABASE_URL });

export async function resetTestDatabase(pool: Pool): Promise<void> {
  const owner = drizzle(pool);
  await migrate(owner, { migrationsFolder: 'drizzle' });
  // These cascade to every other table with rows in it.
  await owner.execute(
    sql`truncate table organizations, users, platform_admins, platform_logs cascade`,
  );
  await resetPlans(pool);
}

/** The four seeded plans, connected to the fake Paystack. */
export async function resetPlans(pool: Pool): Promise<void> {
  await pool.query('delete from plans where key <> all($1)', [
    PUBLIC_PLANS.map(({ key }) => key),
  ]);
  // Emptying organizations takes these with it, since a plan can belong to one.
  for (const { key, name, tier, interval, entitlements } of PUBLIC_PLANS) {
    await pool.query(
      `insert into plans (key, name, tier, interval, plan_code, entitlements)
       values ($1, $2, $3, $4, $5, $6)
       on conflict (key) do update set plan_code = $5, entitlements = $6, discount = null,
         is_public = true, is_active = true, retired_at = null`,
      [key, name, tier, interval, `PLN_${key}_test`, entitlements],
    );
  }
}
