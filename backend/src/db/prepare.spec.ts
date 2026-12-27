import { appDatabaseUrl } from './prepare';

describe('appDatabaseUrl', () => {
  it('swaps the owner for the app role and keeps the rest', () => {
    expect(
      appDatabaseUrl(
        'postgres://orbit:owner-secret@resource-1:5432/orbit?sslmode=disable',
        'app-secret',
      ),
    ).toBe(
      'postgres://nimbus_app:app-secret@resource-1:5432/orbit?sslmode=disable',
    );
  });

  it('survives any character in the password', () => {
    const password = 'p@ss/w:rd%?#';
    const url = new URL(
      appDatabaseUrl('postgres://orbit:x@db:5432/orbit', password),
    );

    expect(url.hostname).toBe('db');
    expect(decodeURIComponent(url.password)).toBe(password);
  });
});
