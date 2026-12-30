import type { PlatformAdmin, PlatformLog, PlatformPayment } from '@/lib/types';
import { seedPlans } from './billing';
import { FESTIVAL, type MockCinema, seedCinemas } from './cinemas';
import { seedPayments } from './payments-waiting';
import {
  type Context,
  id,
  MockError,
  now,
  pageOf,
  type Route,
} from './context';

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;
const CODE_TTL_MS = 10 * MINUTE_MS;
const CODE_COOLDOWN_MS = MINUTE_MS;
const SESSION_MS = 6 * HOUR_MS;
const MAX_TRIES = 3;

export const DEMO_ADMINS = {
  superAdmin: 'kemi@nimbus.example',
  admin: 'femi@nimbus.example',
} as const;

export interface MockPlatform {
  admins: PlatformAdmin[];
  /** Newest first. */
  logs: PlatformLog[];
  codes: Record<string, { code: string; sentAt: number }>;
  tries: Record<string, number>;
  session: { adminId: string; expiresAt: string } | null;
  /** Made-up ones, besides those signed up in the demo. */
  cinemas: MockCinema[];
  /** Newest first. */
  payments: PlatformPayment[];
}

const ago = (ms: number) => new Date(Date.now() - ms).toISOString();

export const seedPlatform = (): MockPlatform => {
  const admin = (
    email: string,
    overrides: Partial<PlatformAdmin> = {},
  ): PlatformAdmin => ({
    id: `platform-${email.split('@')[0]}`,
    email,
    isSuperAdmin: false,
    isBlocked: false,
    blockedAt: null,
    inviteExpiresAt: null,
    joinedAt: null,
    lastSignInAt: null,
    createdAt: ago(40 * DAY_MS),
    ...overrides,
  });
  const log = (
    action: PlatformLog['action'],
    target: string,
    actorEmail: string | null,
    age: number,
    details: PlatformLog['details'] = null,
  ): PlatformLog => ({
    id: `platform-log-${age}`,
    action,
    target,
    actorEmail,
    details,
    createdAt: ago(age),
  });
  const { superAdmin, admin: femi } = DEMO_ADMINS;
  const zainab = 'zainab@nimbus.example';
  const stranger = 'popcorn@somewhere.example';

  return {
    admins: [
      admin(superAdmin, {
        isSuperAdmin: true,
        joinedAt: ago(40 * DAY_MS),
        lastSignInAt: ago(2 * DAY_MS),
      }),
      admin(femi, {
        joinedAt: ago(12 * DAY_MS),
        lastSignInAt: ago(20 * HOUR_MS),
        createdAt: ago(12.4 * DAY_MS),
      }),
      admin(zainab, {
        inviteExpiresAt: ago(-19 * HOUR_MS),
        createdAt: ago(5 * HOUR_MS),
      }),
      admin(stranger, {
        isBlocked: true,
        blockedAt: ago(3 * DAY_MS),
        createdAt: ago(3 * DAY_MS),
      }),
    ],
    logs: [
      log('admin.invited', zainab, superAdmin, 5 * HOUR_MS),
      log('plan.added', 'Pro monthly 2027', superAdmin, 2 * DAY_MS),
      log(
        'cinema.limits_changed',
        'Northlight Cinemas',
        superAdmin,
        2.5 * DAY_MS,
        { reason: FESTIVAL },
      ),
      log('admin.blocked', stranger, null, 3 * DAY_MS),
      log('plan.discount_changed', 'Pro annual', superAdmin, 6 * DAY_MS, {
        from: 0.1,
        to: 0.15,
      }),
      log('admin.joined', femi, femi, 12 * DAY_MS),
      log('admin.invited', femi, superAdmin, 12.4 * DAY_MS),
      log('admin.joined', superAdmin, superAdmin, 40 * DAY_MS),
    ],
    codes: {},
    tries: {},
    session: null,
    cinemas: seedCinemas(superAdmin),
    payments: seedPayments(),
  };
};

type Handler = Route<Context>[2];
type AdminHandler = (
  context: Context,
  me: PlatformAdmin,
) => ReturnType<Handler>;

export const signedIn =
  (handler: AdminHandler): Handler =>
  (context) => {
    const { session, admins } = context.data.platform;
    const me = admins.find(({ id }) => id === session?.adminId);
    if (!session || !me || Date.parse(session.expiresAt) <= Date.now()) {
      throw new MockError(401, 'Unauthorized', 'Sign in to the platform');
    }
    return handler(context, me);
  };

export const superAdminOnly = (handler: AdminHandler): Handler =>
  signedIn((context, me) => {
    if (!me.isSuperAdmin) {
      throw new MockError(
        403,
        'super_admin_only',
        'Only the super admin can perform this action',
      );
    }
    return handler(context, me);
  });

export const record = (
  { data }: Context,
  action: PlatformLog['action'],
  target: string,
  actorEmail: string | null,
  details: PlatformLog['details'] = null,
) =>
  data.platform.logs.unshift({
    id: id(),
    action,
    target,
    actorEmail,
    details,
    createdAt: now(),
  });

const emailOf = ({ body }: Context) =>
  (body as { email: string }).email.trim().toLowerCase();

const findByEmail = ({ data }: Context, email: string) =>
  data.platform.admins.find((item) => item.email === email);

const findAdmin = ({ data, params }: Context) => {
  const admin = data.platform.admins.find((item) => item.id === params[0]);
  if (!admin) throw new MockError(404, 'NotFound', 'Admin not found');
  return admin;
};

const canSignIn = (admin: PlatformAdmin | undefined): admin is PlatformAdmin =>
  admin !== undefined &&
  !admin.isBlocked &&
  (admin.joinedAt !== null ||
    Date.parse(admin.inviteExpiresAt ?? '') > Date.now());

const expired = () =>
  new MockError(400, 'platform_code_expired', 'This code has expired');

const blockedError = () =>
  new MockError(
    403,
    'platform_email_blocked',
    'This email is blocked after too many wrong codes',
  );

const requireNotBlocked = (admin: PlatformAdmin | undefined) => {
  if (admin?.isBlocked) throw blockedError();
};

const newAdmin = (email: string): PlatformAdmin => ({
  id: id(),
  email,
  isSuperAdmin: false,
  isBlocked: false,
  blockedAt: null,
  inviteExpiresAt: null,
  joinedAt: null,
  lastSignInAt: null,
  createdAt: now(),
});

export const platformRoutes: Route<Context>[] = [
  [
    'POST',
    /^\/platform\/auth\/code$/,
    (context) => {
      const { codes } = context.data.platform;
      const email = emailOf(context);
      requireNotBlocked(findByEmail(context, email));
      if (Date.now() - (codes[email]?.sentAt ?? 0) >= CODE_COOLDOWN_MS) {
        const code = String(Math.floor(Math.random() * 1e6)).padStart(6, '0');
        codes[email] = { code, sentAt: Date.now() };
      }
      return { status: 202 };
    },
  ],
  [
    'POST',
    /^\/platform\/auth\/sign-in$/,
    (context) => {
      const { platform } = context.data;
      const email = emailOf(context);
      const admin = findByEmail(context, email);
      requireNotBlocked(admin);

      const sent = platform.codes[email];
      if (!sent || Date.now() - sent.sentAt >= CODE_TTL_MS) throw expired();

      if ((context.body as { code: string }).code !== sent.code) {
        const tries = (platform.tries[email] ?? 0) + 1;
        platform.tries[email] = tries;
        if (tries < MAX_TRIES) {
          return {
            error: new MockError(
              400,
              'platform_code_wrong',
              'This code is not correct',
              { triesLeft: MAX_TRIES - tries },
            ),
          };
        }
        delete platform.codes[email];
        const blocked = admin ?? newAdmin(email);
        if (!admin) platform.admins.push(blocked);
        Object.assign(blocked, { isBlocked: true, blockedAt: now() });
        record(context, 'admin.blocked', email, null);
        return { error: blockedError() };
      }

      delete platform.codes[email];
      delete platform.tries[email];
      if (!canSignIn(admin)) throw expired();
      if (!admin.joinedAt) record(context, 'admin.joined', email, email);
      Object.assign(admin, {
        joinedAt: admin.joinedAt ?? now(),
        inviteExpiresAt: null,
        lastSignInAt: now(),
      });
      platform.session = { adminId: admin.id, expiresAt: ago(-SESSION_MS) };
      return { status: 204 };
    },
  ],
  [
    'POST',
    /^\/platform\/auth\/sign-out$/,
    ({ data }) => {
      data.platform.session = null;
      return { status: 204 };
    },
  ],
  [
    'GET',
    /^\/platform\/auth\/me$/,
    signedIn(({ data }, { id, email, isSuperAdmin }) => ({
      data: {
        id,
        email,
        isSuperAdmin,
        sessionExpiresAt: data.platform.session!.expiresAt,
      },
    })),
  ],
  [
    'GET',
    /^\/platform\/admins$/,
    signedIn(({ data }) => ({ data: data.platform.admins })),
  ],
  [
    'POST',
    /^\/platform\/admins$/,
    superAdminOnly((context, me) => {
      const email = emailOf(context);
      const existing = findByEmail(context, email);
      if (existing?.isBlocked) {
        throw new MockError(409, 'platform_admin_blocked', 'Unblock it first');
      }
      if (existing?.joinedAt) {
        throw new MockError(409, 'platform_admin_exists', 'Already an admin');
      }
      const admin = existing ?? newAdmin(email);
      if (!existing) context.data.platform.admins.push(admin);
      admin.inviteExpiresAt = ago(-DAY_MS);
      record(context, 'admin.invited', email, me.email);
      return { status: 201, data: { admin, emailSent: true } };
    }),
  ],
  [
    'POST',
    /^\/platform\/admins\/([^/]+)\/unblock$/,
    superAdminOnly((context, me) => {
      const { platform } = context.data;
      const admin = findAdmin(context);
      const isStranger =
        !admin.isSuperAdmin && !admin.joinedAt && !admin.inviteExpiresAt;
      if (isStranger) {
        platform.admins = platform.admins.filter((item) => item !== admin);
      }
      Object.assign(admin, { isBlocked: false, blockedAt: null });
      delete platform.tries[admin.email];
      record(context, 'admin.unblocked', admin.email, me.email);
      return { status: 204 };
    }),
  ],
  [
    'DELETE',
    /^\/platform\/admins\/([^/]+)$/,
    superAdminOnly((context, me) => {
      const { platform } = context.data;
      const admin = findAdmin(context);
      if (admin.isSuperAdmin) {
        throw new MockError(
          409,
          'super_admin_required',
          'The super admin can’t be removed',
        );
      }
      if (admin.isBlocked) {
        throw new MockError(409, 'platform_admin_blocked', 'Unblock it first');
      }
      platform.admins = platform.admins.filter((item) => item !== admin);
      record(context, 'admin.removed', admin.email, me.email);
      return { status: 204 };
    }),
  ],
  [
    'GET',
    /^\/platform\/logs$/,
    signedIn(({ data, query }) => pageOf(data.platform.logs, query)),
  ],

  // Not in the API: the demo sends no email, so it shows the code on the page instead.
  [
    'GET',
    /^\/demo\/platform\/code$/,
    (context) => {
      const email = context.query.get('email')!.trim().toLowerCase();
      return {
        data: {
          code: canSignIn(findByEmail(context, email))
            ? (context.data.platform.codes[email]?.code ?? null)
            : null,
        },
      };
    },
  ],
  // Not in the API: a way back in after blocking the demo's own admins.
  [
    'POST',
    /^\/demo\/platform\/reset$/,
    ({ data }) => {
      data.platform = seedPlatform();
      for (const organization of data.organizations) {
        organization.customLimits = [];
      }
      const samples = seedPlans();
      // The demo's cinema can be on a plan that was added here.
      const inUse = data.plans.filter(
        ({ id: planId }) =>
          !samples.some((plan) => plan.id === planId) &&
          data.organizations.some(({ billing: { subscription, checkout } }) =>
            [
              subscription?.planId,
              subscription?.pendingPlanId,
              checkout?.planId,
            ].includes(planId),
          ),
      );
      data.plans = [
        ...samples,
        ...inUse.map((plan) => ({ ...plan, status: 'retired' as const })),
      ];
      return { status: 204 };
    },
  ],
];
