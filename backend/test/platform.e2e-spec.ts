import request from 'supertest';
import type { RedisClientType } from 'redis';
import { REDIS_CLIENT } from '@src/common/cache';
import { DAY_MS, MINUTE_MS } from '@src/common/util';
import { PlatformAdminsService } from '@src/platform/platform-admins.service';
import { PLATFORM_COOKIE } from '@src/platform/platform-cookie';
import { MAX_CODE_TRIES } from '@src/platform/platform.constants';
import { useE2eApp } from './utils/e2e-app';

const SUPER_ADMIN = 'super@nimbus.test';

interface Admin {
  id: string;
  email: string;
  isSuperAdmin: boolean;
  isBlocked: boolean;
  inviteExpiresAt: string | null;
  joinedAt: string | null;
}

describe('Platform access (e2e)', () => {
  const e2e = useE2eApp();
  const { ctx, http, signup } = e2e;
  let count = 0;
  const newEmail = () => `admin${++count}@nimbus.test`;

  const redis = () => ctx.app.get<RedisClientType>(REDIS_CLIENT);
  const askForCode = (email: string) =>
    http().post('/platform/auth/code').send({ email });
  const signIn = (email: string, code: string) =>
    http().post('/platform/auth/sign-in').send({ email, code });

  /** The code emailed to this address, or undefined when nothing was sent. */
  const requestCode = async (email: string): Promise<string | undefined> => {
    await redis().del(`platform:code:${email}`);
    ctx.platformMail.mockClear();
    await askForCode(email).expect(202);
    const calls = ctx.platformMail.mock.calls as [string, { text: string }][];
    const sent = calls.find(([to]) => to === email);
    return sent && /\b\d{6}\b/.exec(sent[1].text)![0];
  };
  const wrong = (code = '000000') => (code === '000000' ? '111111' : '000000');

  const cookieFrom = (res: request.Response) =>
    (res.headers['set-cookie'] as unknown as string[])[0];
  const enter = async (email: string): Promise<string> => {
    const code = await requestCode(email);
    const res = await signIn(email, code!).expect(204);
    return cookieFrom(res).split(';')[0];
  };
  const as = (cookie: string) => ({
    get: (path: string) => http().get(path).set('cookie', cookie),
    post: (path: string, body?: object) =>
      http().post(path).set('cookie', cookie).send(body),
    delete: (path: string) => http().delete(path).set('cookie', cookie),
  });
  const adminsOf = async (cookie: string) =>
    (await as(cookie).get('/platform/admins').expect(200)).body.data as Admin[];
  const find = async (cookie: string, email: string) =>
    (await adminsOf(cookie)).find((admin) => admin.email === email);
  const blockWithGuesses = async (email: string) => {
    const code = await requestCode(email);
    for (let i = 0; i < MAX_CODE_TRIES; i++) {
      await signIn(email, wrong(code));
    }
  };

  let superAdmin: string;
  const invite = (email: string) =>
    as(superAdmin).post('/platform/admins', { email });
  const join = async () => {
    const email = newEmail();
    await invite(email).expect(201);
    return { email, cookie: await enter(email) };
  };

  beforeAll(async () => {
    // Left behind by earlier runs.
    const keys = await redis().keys('platform:*');
    if (keys.length) await redis().del(keys);
    superAdmin = await enter(SUPER_ADMIN);
  });

  describe('signing in', () => {
    it('lets the super admin from the settings in, for six hours', async () => {
      const code = await requestCode(SUPER_ADMIN);
      const res = await signIn(SUPER_ADMIN.toUpperCase(), code!).expect(204);

      const cookie = cookieFrom(res);
      expect(cookie).toMatch(new RegExp(`^${PLATFORM_COOKIE}=`));
      expect(cookie).toContain('HttpOnly');
      expect(cookie).toContain('SameSite=Strict');
      expect(cookie).toContain('Path=/platform');
      expect(cookie).toContain('Max-Age=21600');

      const me = await as(cookie.split(';')[0])
        .get('/platform/auth/me')
        .expect(200);
      expect(me.body.data).toMatchObject({
        email: SUPER_ADMIN,
        isSuperAdmin: true,
      });
    });

    it('stops at the end of the six hours', async () => {
      const cookie = await enter(SUPER_ADMIN);
      await ctx.ownerPool.query(
        `update platform_sessions set expires_at = now()
         where id = (select id from platform_sessions order by created_at desc limit 1)`,
      );
      await as(cookie).get('/platform/auth/me').expect(401);
      await as(superAdmin).get('/platform/auth/me').expect(200);
    });

    it('takes each code once, and only the newest one', async () => {
      const first = await requestCode(SUPER_ADMIN);
      const second = await requestCode(SUPER_ADMIN);
      if (first !== second) {
        await signIn(SUPER_ADMIN, first!).expect(400);
      }
      await signIn(SUPER_ADMIN, second!).expect(204);

      const reused = await signIn(SUPER_ADMIN, second!).expect(400);
      expect(reused.body.error.code).toBe('platform_code_expired');
    });

    it('lets one of two people using the same code in', async () => {
      const code = await requestCode(SUPER_ADMIN);
      const statuses = await Promise.all(
        [1, 2].map(async () => (await signIn(SUPER_ADMIN, code!)).status),
      );
      expect(statuses.sort()).toEqual([204, 400]);
      await redis().del(`platform:tries:${SUPER_ADMIN}`);
    });

    it('sends at most one code a minute', async () => {
      await requestCode(SUPER_ADMIN);
      ctx.platformMail.mockClear();
      await askForCode(SUPER_ADMIN).expect(202);
      expect(ctx.platformMail).not.toHaveBeenCalled();
    });

    it('signs out for good', async () => {
      const cookie = await enter(SUPER_ADMIN);
      await as(cookie).post('/platform/auth/sign-out').expect(204);
      await as(cookie).get('/platform/auth/me').expect(401);
    });

    it('tells strangers nothing: same answers, but no email', async () => {
      const stranger = newEmail();
      expect(await requestCode(stranger)).toBeUndefined();

      const res = await signIn(stranger, '123456').expect(400);
      expect(res.body.error).toMatchObject({
        code: 'platform_code_wrong',
        details: { triesLeft: MAX_CODE_TRIES - 1 },
      });
    });
  });

  describe('wrong codes', () => {
    it('blocks an email after the third one, and keeps out the right code too', async () => {
      const { email, cookie } = await join();
      const code = await requestCode(email);

      for (const triesLeft of [2, 1]) {
        const res = await signIn(email, wrong(code)).expect(400);
        expect(res.body.error.details).toEqual({ triesLeft });
      }
      const third = await signIn(email, wrong(code)).expect(403);
      expect(third.body.error.code).toBe('platform_email_blocked');

      await signIn(email, code!).expect(403);
      await askForCode(email).expect(403);
      expect(await find(superAdmin, email)).toMatchObject({ isBlocked: true });

      // Whoever is guessing can't throw out the real admin.
      await as(cookie).get('/platform/auth/me').expect(200);
    });

    it('counts them across codes, so a new code gives no new tries', async () => {
      const { email } = await join();
      for (let i = 0; i < MAX_CODE_TRIES - 1; i++) {
        const code = await requestCode(email);
        await signIn(email, wrong(code)).expect(400);
      }
      const code = await requestCode(email);
      await signIn(email, wrong(code)).expect(403);
    });

    it('starts the count over after a sign-in', async () => {
      const { email } = await join();
      const code = await requestCode(email);
      await signIn(email, wrong(code)).expect(400);
      await signIn(email, code!).expect(204);

      const next = await requestCode(email);
      const res = await signIn(email, wrong(next)).expect(400);
      expect(res.body.error.details).toEqual({ triesLeft: 2 });
    });

    it('allows three guesses in all when many arrive at once', async () => {
      const { email } = await join();
      const code = await requestCode(email);
      const results = await Promise.all(
        Array.from({ length: 10 }, () => signIn(email, wrong(code))),
      );
      const counted = results.filter(
        ({ body }) =>
          (body as { error: { code: string } }).error.code ===
          'platform_code_wrong',
      );
      expect(counted).toHaveLength(MAX_CODE_TRIES - 1);
      await signIn(email, code!).expect(403);
    });

    it('blocks strangers too, by adding them to the table', async () => {
      const stranger = newEmail();
      await blockWithGuesses(stranger);
      const blocked = await find(superAdmin, stranger);
      expect(blocked).toMatchObject({ isBlocked: true, joinedAt: null });

      const invited = await invite(stranger).expect(409);
      expect(invited.body.error.code).toBe('platform_admin_blocked');
      const removed = await as(superAdmin)
        .delete(`/platform/admins/${blocked!.id}`)
        .expect(409);
      expect(removed.body.error.code).toBe('platform_admin_blocked');

      // Forgotten, not let in.
      await as(superAdmin)
        .post(`/platform/admins/${blocked!.id}/unblock`)
        .expect(204);
      expect(await find(superAdmin, stranger)).toBeUndefined();
      expect(await requestCode(stranger)).toBeUndefined();
    });

    it('an unblocked admin can sign in again', async () => {
      const { email } = await join();
      await blockWithGuesses(email);
      const { id } = (await find(superAdmin, email))!;
      await as(superAdmin).post(`/platform/admins/${id}/unblock`).expect(204);
      await enter(email);
    });
  });

  describe('admins', () => {
    it('invites by email for 24 hours, and the first sign-in accepts', async () => {
      const email = newEmail();
      ctx.platformMail.mockClear();
      const res = await invite(email).expect(201);
      expect(res.body.data).toMatchObject({
        emailSent: true,
        admin: { email, isSuperAdmin: false, joinedAt: null },
      });
      const { inviteExpiresAt } = res.body.data.admin as Admin;
      const lasts = new Date(inviteExpiresAt!).getTime() - Date.now();
      expect(Math.abs(lasts - DAY_MS)).toBeLessThan(MINUTE_MS);

      const [to, sent] = ctx.platformMail.mock.lastCall as [
        string,
        { text: string },
      ];
      expect(to).toBe(email);
      expect(sent.text).toContain('http://localhost:5173/platform');

      await enter(email);
      const joined = await find(superAdmin, email);
      expect(joined!.joinedAt).not.toBeNull();
      expect(joined!.inviteExpiresAt).toBeNull();
      const again = await invite(email).expect(409);
      expect(again.body.error.code).toBe('platform_admin_exists');
    });

    it('sends no code once the invitation has expired, until it is sent again', async () => {
      const email = newEmail();
      await invite(email).expect(201);
      await ctx.ownerPool.query(
        'update platform_admins set invite_expires_at = now() where email = $1',
        [email],
      );
      expect(await requestCode(email)).toBeUndefined();

      await invite(email).expect(201);
      await enter(email);
    });

    it('a code asked for before the invitation expired no longer works', async () => {
      const email = newEmail();
      await invite(email).expect(201);
      const code = await requestCode(email);
      await ctx.ownerPool.query(
        'update platform_admins set invite_expires_at = now() where email = $1',
        [email],
      );
      const res = await signIn(email, code!).expect(400);
      expect(res.body.error.code).toBe('platform_code_expired');
    });

    it('removing someone signs them out at once', async () => {
      const { email, cookie } = await join();
      const { id } = (await find(superAdmin, email))!;
      await as(superAdmin).delete(`/platform/admins/${id}`).expect(204);
      await as(cookie).get('/platform/auth/me').expect(401);
      expect(await requestCode(email)).toBeUndefined();
    });

    it('only the super admin manages them; the others can look', async () => {
      const { cookie } = await join();
      const me = as(cookie);
      const { id } = (await find(cookie, SUPER_ADMIN))!;

      const refused = await me
        .post('/platform/admins', { email: newEmail() })
        .expect(403);
      expect(refused.body.error.code).toBe('super_admin_only');
      await me.delete(`/platform/admins/${id}`).expect(403);
      await me.post(`/platform/admins/${id}/unblock`).expect(403);
      await me.get('/platform/logs').expect(200);
    });

    it('nobody can remove the super admin', async () => {
      const { id } = (await find(superAdmin, SUPER_ADMIN))!;
      const res = await as(superAdmin)
        .delete(`/platform/admins/${id}`)
        .expect(409);
      expect(res.body.error.code).toBe('super_admin_required');
    });

    it('lists who did what, newest first', async () => {
      const { email } = await join();
      const { id } = (await find(superAdmin, email))!;
      await as(superAdmin).delete(`/platform/admins/${id}`).expect(204);

      const res = await as(superAdmin)
        .get('/platform/logs?limit=3')
        .expect(200);
      expect(res.body.data).toMatchObject([
        { action: 'admin.removed', actorEmail: SUPER_ADMIN, target: email },
        { action: 'admin.joined', actorEmail: email, target: email },
        { action: 'admin.invited', actorEmail: SUPER_ADMIN, target: email },
      ]);
      expect(res.body.meta).toMatchObject({ page: 1, hasNextPage: true });
    });
  });

  describe('kept apart from cinemas', () => {
    it('a cinema sign-in never opens the platform, nor the other way round', async () => {
      const owner = await signup();
      await http()
        .get('/platform/admins')
        .set('authorization', `Bearer ${owner.accessToken}`)
        .expect(401);
      await as(superAdmin).get('/auth/me').expect(401);
      await as(superAdmin).get('/dashboard/activity').expect(401);
    });

    it('only the dashboard can use the cookie', async () => {
      const from = (origin: string) =>
        as(superAdmin).get('/platform/auth/me').set('origin', origin);
      await from('http://localhost:5173').expect(200);
      await from('https://someone-else.nimbus.test').expect(403);
    });
  });

  describe('a restart', () => {
    const restart = (email: string) =>
      ctx.app.get(PlatformAdminsService).syncSuperAdmin(email);

    it('unblocks the super admin', async () => {
      await blockWithGuesses(SUPER_ADMIN);
      await askForCode(SUPER_ADMIN).expect(403);
      await restart(SUPER_ADMIN);
      await enter(SUPER_ADMIN);
      await as(superAdmin).get('/platform/auth/me').expect(200);
    });

    it('hands the role over when the setting changes', async () => {
      const { email, cookie } = await join();
      await restart(email);

      await as(superAdmin).get('/platform/auth/me').expect(401);
      expect(await requestCode(SUPER_ADMIN)).toBeUndefined();
      const admins = await adminsOf(cookie);
      expect(admins.filter((admin) => admin.isSuperAdmin)).toMatchObject([
        { email },
      ]);

      await restart(SUPER_ADMIN);
      superAdmin = await enter(SUPER_ADMIN);
      expect(await find(superAdmin, email)).toBeUndefined();
    });
  });
});
