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
  for (const { key, entitlements } of PUBLIC_PLANS) {
    await pool.query(
      `update plans set plan_code = $2, entitlements = $3, discount = null,
         is_public = true, is_active = true, retired_at = null where key = $1`,
      [key, `PLN_${key}_test`, entitlements],
    );
  }
}
