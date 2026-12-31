import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/lib/api';
import { request, setAccessToken } from '@/lib/api-client';
import { platformApi } from '@/lib/platform-api';
import { DEMO_USERS } from './data';
import { DEMO_ADMINS } from './platform';
import { resetMockData } from './server';

const codeFor = async (email: string) => {
  await platformApi.requestCode(email);
  const { code } = await request<{ code: string | null }>(
    `/demo/platform/code?email=${email}`,
    { auth: false },
  );
  return code;
};
const signIn = async (email: string) =>
  platformApi.signIn(email, (await codeFor(email))!);
const wrong = (code: string | null) =>
  code === '000000' ? '111111' : '000000';

beforeEach(() => {
  vi.stubGlobal('location', { pathname: '/demo' });
  vi.stubGlobal('fetch', () => {
    throw new Error('The mock must never use the network');
  });
  resetMockData();
  setAccessToken(null);
});

describe('mock platform', () => {
  it('signs in with a code that works once', async () => {
    await expect(platformApi.session()).resolves.toBeNull();
    const code = await codeFor(DEMO_ADMINS.superAdmin);
    await platformApi.signIn(DEMO_ADMINS.superAdmin, code!);
    await expect(platformApi.session()).resolves.toMatchObject({
      email: DEMO_ADMINS.superAdmin,
      isSuperAdmin: true,
    });
    await expect(
      platformApi.signIn(DEMO_ADMINS.superAdmin, code!),
    ).rejects.toMatchObject({ code: 'platform_code_expired' });

    await platformApi.signOut();
    await expect(platformApi.session()).resolves.toBeNull();
  });

  it('is closed to cinema staff', async () => {
    await api.auth.login({ email: DEMO_USERS.owner, password: 'demo' });
    await expect(platformApi.admins()).rejects.toMatchObject({ status: 401 });
  });

  it('blocks an email for good after three wrong codes', async () => {
    const stranger = 'nobody@example.com';
    await expect(codeFor(stranger)).resolves.toBeNull();
    for (const email of [stranger, DEMO_ADMINS.admin]) {
      const code = await codeFor(email);
      const guess = () => platformApi.signIn(email, wrong(code));
      await expect(guess()).rejects.toMatchObject({
        details: { triesLeft: 2 },
      });
      await expect(guess()).rejects.toMatchObject({
        details: { triesLeft: 1 },
      });
      await expect(guess()).rejects.toMatchObject({
        code: 'platform_email_blocked',
      });
      await expect(platformApi.requestCode(email)).rejects.toMatchObject({
        code: 'platform_email_blocked',
      });
    }
  });

  it('lets only the super admin manage the others', async () => {
    await signIn(DEMO_ADMINS.admin);
    await expect(
      platformApi.invite('new@nimbus.example'),
    ).rejects.toMatchObject({ code: 'super_admin_only' });

    await signIn(DEMO_ADMINS.superAdmin);
    const { admin } = await platformApi.invite('new@nimbus.example');
    await platformApi.remove(admin.id);
    const { data } = await platformApi.logs(1);
    expect(data.slice(0, 2).map(({ action }) => action)).toEqual([
      'admin.removed',
      'admin.invited',
    ]);
  });

  it('lets an invited person join', async () => {
    await signIn('zainab@nimbus.example');
    const admins = await platformApi.admins();
    expect(
      admins.find(({ email }) => email === 'zainab@nimbus.example'),
    ).toMatchObject({ inviteExpiresAt: null, joinedAt: expect.any(String) });
  });
});
