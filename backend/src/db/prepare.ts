import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Client } from 'pg';

const APP_ROLE = 'nimbus_app';
const MIGRATION_LOCK = 'nimbus:migrations';

/** The same database, signed in as the role that row-level security applies to. */
export const appDatabaseUrl = (ownerUrl: string, password: string): string => {
  const url = new URL(ownerUrl);
  url.username = APP_ROLE;
  url.password = encodeURIComponent(password);
  return url.toString();
};

/** Creates or updates the app role, then applies any pending migrations. Safe to run every time. */
export const prepareDatabase = async (
  ownerUrl: string,
  appPassword: string,
  migrationsFolder: string,
): Promise<void> => {
  const client = new Client({ connectionString: ownerUrl });
  await client.connect();

  try {
    await client.query('SELECT pg_advisory_lock(hashtext($1))', [
      MIGRATION_LOCK,
    ]);

    const { rowCount } = await client.query(
      'SELECT 1 FROM pg_roles WHERE rolname = $1',
      [APP_ROLE],
    );
    await client.query(
      `${rowCount ? 'ALTER' : 'CREATE'} ROLE ${APP_ROLE} LOGIN PASSWORD ${client.escapeLiteral(appPassword)}
        NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE`,
    );

    await migrate(drizzle(client), { migrationsFolder });
  } finally {
    await client.end();
  }
};
