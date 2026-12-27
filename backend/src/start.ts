import { join } from 'path';
import { appDatabaseUrl, prepareDatabase } from './db/prepare';

/** Starts a deployed API: brings the database up to date, then runs as the app role. */
async function start() {
  const ownerUrl = process.env.MIGRATION_DATABASE_URL;
  const appPassword = process.env.NIMBUS_APP_DB_PASSWORD;

  if (!ownerUrl || !appPassword) {
    throw new Error(
      'MIGRATION_DATABASE_URL and NIMBUS_APP_DB_PASSWORD are required',
    );
  }

  await prepareDatabase(ownerUrl, appPassword, join(process.cwd(), 'drizzle'));

  process.env.DATABASE_URL = appDatabaseUrl(ownerUrl, appPassword);
  delete process.env.MIGRATION_DATABASE_URL;
  delete process.env.NIMBUS_APP_DB_PASSWORD;

  await import('./main.js');
}

start().catch((error) => {
  console.error('Nimbus could not start:', error);
  process.exit(1);
});
