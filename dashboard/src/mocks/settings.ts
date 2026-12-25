import { canManageMember } from '@/lib/access';
import type {
  Access,
  ApiKeyType,
  MailConfigInput,
  Organization,
  OrganizationSettings,
  WebhookEndpointInput,
} from '@/lib/types';
import {
  id,
  MockError,
  notFound,
  now,
  organizationOf,
  pageOf,
  requireFeature,
  requireManager,
  requireOwner,
  type Route,
  type SignedInContext,
} from './context';
import type { MockPaymentConfig } from './data';
import { canRetry, emailsFor, previewEmail } from './emails';
import { deliveriesFor } from './webhooks';

const INVITATION_MS = 7 * 24 * 60 * 60_000;
/** Paystack's call comes a moment after the payment. */
const WEBHOOK_DELAY_MS = 3500;
/** The Basic plan's, which test mode always uses. */
const LIMITS = { members: 5, api_keys: 2, webhook_endpoints: 1 } as const;
const VERIFICATION_AMOUNTS = {
  NGN: 50_000,
  GHS: 1_000,
  ZAR: 1_000,
  KES: 10_000,
  USD: 100,
};

const requireBelow = (key: string, limit: number, current: number) => {
  if (current >= limit) {
    throw new MockError(
      403,
      'plan_limit_reached',
      `Your plan allows ${limit} for ${key}`,
      { key, limit, current },
    );
  }
};

const refreshVerification = (context: SignedInContext) => {
  const { verification } = organizationOf(context);
  if (
    !verification.isVerified &&
    verification.paymentConfig.live &&
    verification.mailConfig
  ) {
    verification.isVerified = true;
    verification.verifiedAt = now();
  }
  return { data: { isVerified: verification.isVerified } };
};

const paymentsOf = (context: SignedInContext) => {
  requireOwner(context);
  const config = organizationOf(context).payments[context.mode];
  if (!config) return null;
  const { paidAt, ...view } = config;
  if (!paidAt || Date.now() - Date.parse(paidAt) < WEBHOOK_DELAY_MS) {
    return view;
  }
  return { ...view, isWebhookVerified: true, webhookVerifiedAt: paidAt };
};

const colleagues = ({ data, user }: SignedInContext) =>
  data.users.filter((item) => item.organizationId === user.organizationId);

const isInScope = ({ user }: SignedInContext, { locationIds }: Access) =>
  !user.locationIds.length ||
  (locationIds.length > 0 &&
    locationIds.every((item) => user.locationIds.includes(item)));

const requireControl = ({ user }: SignedInContext, member: Access) => {
  if (!canManageMember(user, member)) {
    throw new MockError(
      403,
      'insufficient_role',
      'You can only manage members below your role',
    );
  }
};

const findMember = (context: SignedInContext, userId: string) => {
  requireManager(context);
  const member = colleagues(context).find((item) => item.id === userId);
  if (!member) throw notFound('Member');
  requireControl(context, member);
  return member;
};

const findInvitation = (context: SignedInContext, invitationId: string) => {
  requireManager(context);
  const invitation = context.data.invitations.find(
    (item) =>
      item.id === invitationId &&
      item.organizationId === context.user.organizationId,
  );
  if (!invitation) throw notFound('Invitation');
  requireControl(context, invitation);
  return invitation;
};

/** Checks a change to who is an owner before it is made. */
const requireOtherOwner = (context: SignedInContext, userId: string) => {
  const others = colleagues(context).filter(
    (item) => item.role === 'owner' && item.id !== userId,
  );
  if (!others.length) {
    throw new MockError(
      409,
      'last_owner',
      'An organization must keep at least one owner',
    );
  }
};

const keysOf = ({ data, user, mode }: SignedInContext) =>
  data.apiKeys.filter(
    (key) =>
      key.organizationId === user.organizationId &&
      key.livemode === (mode === 'live'),
  );

const requireLive = (context: SignedInContext) => {
  if (context.mode === 'test') return;
  const { verification, subscription } = organizationOf(context);
  if (!verification.isVerified) {
    throw new MockError(403, 'org_not_verified', 'Live mode isn’t open yet');
  }
  if (!subscription) {
    throw new MockError(
      403,
      'subscription_inactive',
      'Live mode needs an active subscription',
    );
  }
};

const makeKey = (context: SignedInContext, type: ApiKeyType) => {
  const { data, user, mode } = context;
  const prefix = `${type === 'secret' ? 'sk' : 'pk'}_${mode}_`;
  const secret = `demo${id().replaceAll('-', '').slice(0, 28)}`;
  const key = {
    id: id(),
    organizationId: user.organizationId,
    type,
    livemode: mode === 'live',
    prefix,
    last4: secret.slice(-4),
    revokedAt: null,
    createdAt: now(),
  };
  data.apiKeys.push(key);
  return { status: 201, data: { ...key, key: prefix + secret } };
};

const findKey = (context: SignedInContext, keyId: string) => {
  requireOwner(context);
  const key = keysOf(context).find(
    (item) => item.id === keyId && !item.revokedAt,
  );
  if (!key) throw notFound('Active API key');
  return key;
};

const endpointsOf = (context: SignedInContext) => {
  requireOwner(context);
  return context.data.webhookEndpoints
    .filter(
      (item) =>
        item.organizationId === context.user.organizationId &&
        item.mode === context.mode,
    )
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
};

const findEndpoint = (context: SignedInContext, endpointId: string) => {
  const endpoint = endpointsOf(context).find((item) => item.id === endpointId);
  if (!endpoint) throw notFound('Webhook endpoint');
  return endpoint;
};

const newSecret = () => `whsec_demo${id().replaceAll('-', '')}`;

const wanted = <T extends object>(items: T[], query: URLSearchParams) =>
  items.filter((item) =>
    [...query].every(
      ([name, value]) =>
        !(name in item) || String(item[name as keyof T]) === value,
    ),
  );

const changeSettings = (
  context: SignedInContext,
  changes: Partial<OrganizationSettings>,
) => {
  const organization = organizationOf(context);
  organization.settings = { ...organization.settings, ...changes };
  return { data: organization.settings };
};

export const settingsRoutes: Route<SignedInContext>[] = [
  [
    'GET',
    /^\/dashboard\/organization$/,
    (context) => {
      const { id, name, country, currency, notificationEmail, verification } =
        organizationOf(context);
      return {
        data: { id, name, country, currency, notificationEmail, verification },
      };
    },
  ],
  [
    'PATCH',
    /^\/dashboard\/organization$/,
    (context) => {
      requireOwner(context);
      Object.assign(organizationOf(context), context.body as Organization);
      return { status: 204 };
    },
  ],
  [
    'GET',
    /^\/dashboard\/organization\/settings$/,
    (context) => ({ data: organizationOf(context).settings }),
  ],
  [
    'PATCH',
    /^\/dashboard\/organization\/settings$/,
    (context) => {
      requireOwner(context);
      const changes = context.body as Partial<OrganizationSettings>;
      if (changes.sendTestEmailsToMe !== undefined) {
        organizationOf(context).testEmailsSince = changes.sendTestEmailsToMe
          ? now()
          : null;
      }
      return changeSettings(context, changes);
    },
  ],
  [
    'PATCH',
    /^\/dashboard\/organization\/settings\/branding$/,
    (context) => {
      requireOwner(context);
      requireFeature(context, 'email.branding');
      return changeSettings(
        context,
        context.body as Partial<OrganizationSettings>,
      );
    },
  ],
  ...(['POST', 'DELETE'] as const).map((method): Route<SignedInContext> => [
    method,
    /^\/dashboard\/organization\/settings\/branding\/(logo|image)$/,
    (context) => {
      requireOwner(context);
      requireFeature(context, 'email.branding');
      const picture = method === 'POST' ? (context.body as string) : null;
      return changeSettings(
        context,
        context.params[0] === 'logo'
          ? { companyLogo: picture }
          : { emailHeaderImage: picture },
      );
    },
  ]),

  [
    'GET',
    /^\/dashboard\/billing$/,
    (context) => {
      requireOwner(context);
      const { subscription, features } = organizationOf(context);
      return {
        data: {
          subscription: subscription && { status: subscription },
          entitlements: {
            'members.max': LIMITS.members,
            'email.branding': features.includes('email.branding'),
          },
        },
      };
    },
  ],

  [
    'GET',
    /^\/dashboard\/members$/,
    (context) => {
      requireManager(context);
      return {
        data: {
          members: colleagues(context)
            .filter((item) => isInScope(context, item))
            .map(({ id: userId, ...member }) => ({ userId, ...member })),
          invitations: context.data.invitations.filter(
            (item) =>
              item.organizationId === context.user.organizationId &&
              isInScope(context, item),
          ),
        },
      };
    },
  ],
  [
    'POST',
    /^\/dashboard\/members\/invitations$/,
    (context) => {
      requireManager(context);
      const { data, user, body } = context;
      const { email, role, locationIds } = body as Access & { email: string };
      requireControl(context, { role, locationIds });
      const waiting = data.invitations.filter(
        (item) => item.organizationId === user.organizationId,
      );
      requireBelow(
        'members.max',
        LIMITS.members,
        colleagues(context).length + waiting.length,
      );
      const address = email.toLowerCase();
      const existing = data.users.find((item) => item.email === address);
      if (existing) {
        const isColleague = existing.organizationId === user.organizationId;
        throw new MockError(
          409,
          isColleague ? 'already_member' : 'email_belongs_to_another_org',
          isColleague
            ? `${address} is already a member`
            : `${address} already belongs to another organization`,
        );
      }
      if (waiting.some((item) => item.email === address)) {
        throw new MockError(
          409,
          'invitation_exists',
          `${address} already has a pending invitation`,
        );
      }
      const invitation = {
        id: id(),
        organizationId: user.organizationId,
        email: address,
        role,
        locationIds,
        expiresAt: new Date(Date.now() + INVITATION_MS).toISOString(),
      };
      data.invitations.push(invitation);
      return { status: 201, data: { invitation, emailSent: true } };
    },
  ],
  [
    'POST',
    /^\/dashboard\/members\/invitations\/([^/]+)\/resend$/,
    (context) => {
      const invitation = findInvitation(context, context.params[0]);
      invitation.expiresAt = new Date(Date.now() + INVITATION_MS).toISOString();
      return { data: { invitation, emailSent: true } };
    },
  ],
  [
    'DELETE',
    /^\/dashboard\/members\/invitations\/([^/]+)$/,
    (context) => {
      const { id } = findInvitation(context, context.params[0]);
      const { data } = context;
      data.invitations = data.invitations.filter((item) => item.id !== id);
      return { status: 204 };
    },
  ],
  [
    'PATCH',
    /^\/dashboard\/members\/([^/]+)$/,
    (context) => {
      const member = findMember(context, context.params[0]);
      const change = context.body as Access;
      requireControl(context, change);
      if (change.role !== 'owner') requireOtherOwner(context, member.id);
      Object.assign(member, change);
      return { status: 204 };
    },
  ],
  [
    'DELETE',
    /^\/dashboard\/members\/([^/]+)$/,
    (context) => {
      const { id } = findMember(context, context.params[0]);
      requireOtherOwner(context, id);
      context.data.users = context.data.users.filter((item) => item.id !== id);
      return { status: 204 };
    },
  ],

  [
    'GET',
    /^\/dashboard\/payments\/config$/,
    (context) => ({ data: paymentsOf(context) }),
  ],
  [
    'PUT',
    /^\/dashboard\/payments\/config$/,
    (context) => {
      requireOwner(context);
      const { payments, verification } = organizationOf(context);
      const config: MockPaymentConfig = {
        status: 'verified',
        lastError: null,
        verifiedAt: now(),
        // Not from the key that was typed in, which is never kept.
        last4: 'demo',
        isWebhookVerified: false,
        webhookVerifiedAt: null,
        paidAt: null,
      };
      payments[context.mode] = config;
      verification.paymentConfig[context.mode] = 'verified';
      return refreshVerification(context);
    },
  ],
  [
    'POST',
    /^\/dashboard\/payments\/config\/webhooks\/verify$/,
    (context) => {
      const { payments, currency } = organizationOf(context);
      const view = paymentsOf(context);
      if (!view) {
        throw new MockError(
          409,
          'payment_config_not_verified',
          'The payment config must be connected first',
        );
      }
      if (view.isWebhookVerified) {
        return { data: { status: 'already_verified' } };
      }
      payments[context.mode]!.paidAt = now();
      const reference = `nmb-${id().slice(0, 8)}`;
      return {
        data: {
          status: 'started',
          reference,
          // Straight back to the page Paystack returns to, since the demo never leaves the browser.
          authorizationUrl: `/settings/payments?reference=${reference}`,
          amount: VERIFICATION_AMOUNTS[currency],
          currency,
        },
      };
    },
  ],

  [
    'GET',
    /^\/dashboard\/emails\/config$/,
    (context) => {
      requireOwner(context);
      return { data: organizationOf(context).mail };
    },
  ],
  [
    'PUT',
    /^\/dashboard\/emails\/config$/,
    (context) => {
      requireOwner(context);
      const { provider, fromEmail, fromName, replyTo } =
        context.body as MailConfigInput;
      const organization = organizationOf(context);
      organization.mail = {
        provider,
        fromEmail,
        fromName,
        replyTo: replyTo ?? null,
        status: 'verified',
        lastError: null,
        verifiedAt: now(),
      };
      organization.verification.mailConfig = 'verified';
      return refreshVerification(context);
    },
  ],
  [
    'GET',
    /^\/dashboard\/emails\/deliveries$/,
    (context) => {
      requireManager(context);
      return pageOf(wanted(emailsFor(context), context.query), context.query);
    },
  ],
  [
    'GET',
    /^\/dashboard\/emails\/deliveries\/([^/]+)\/preview$/,
    (context) => {
      requireManager(context);
      return { data: previewEmail(context, context.params[0]) };
    },
  ],
  [
    'POST',
    /^\/dashboard\/emails\/deliveries\/retry$/,
    (context) => {
      requireManager(context);
      const failed = emailsFor(context).filter(canRetry);
      for (const { id } of failed) context.data.emailRetries[id] = now();
      return { data: { retried: failed.length } };
    },
  ],
  [
    'POST',
    /^\/dashboard\/emails\/deliveries\/([^/]+)\/retry$/,
    (context) => {
      requireManager(context);
      const [emailId] = context.params;
      const email = emailsFor(context).find(({ id }) => id === emailId);
      if (!email || !canRetry(email)) {
        throw new MockError(
          409,
          'email_not_retryable',
          'This email is not a failed send that a retry can fix',
        );
      }
      context.data.emailRetries[emailId] = now();
      return { data: { retried: 1 } };
    },
  ],

  [
    'GET',
    /^\/dashboard\/api-keys$/,
    (context) => {
      requireOwner(context);
      return {
        data: keysOf(context).sort((a, b) =>
          b.createdAt.localeCompare(a.createdAt),
        ),
      };
    },
  ],
  [
    'POST',
    /^\/dashboard\/api-keys$/,
    (context) => {
      requireOwner(context);
      requireLive(context);
      requireBelow(
        `api_keys.${context.mode}.max`,
        LIMITS.api_keys,
        keysOf(context).filter(({ revokedAt }) => !revokedAt).length,
      );
      return makeKey(context, (context.body as { type: ApiKeyType }).type);
    },
  ],
  [
    'POST',
    /^\/dashboard\/api-keys\/([^/]+)\/roll$/,
    (context) => {
      const key = findKey(context, context.params[0]);
      requireLive(context);
      key.revokedAt = now();
      return makeKey(context, key.type);
    },
  ],
  [
    'DELETE',
    /^\/dashboard\/api-keys\/([^/]+)$/,
    (context) => {
      const key = findKey(context, context.params[0]);
      key.revokedAt = now();
      return { data: key };
    },
  ],

  [
    'GET',
    /^\/dashboard\/webhooks\/endpoints$/,
    (context) => ({ data: endpointsOf(context) }),
  ],
  [
    'POST',
    /^\/dashboard\/webhooks\/endpoints$/,
    (context) => {
      requireBelow(
        `webhook_endpoints.${context.mode}.max`,
        LIMITS.webhook_endpoints,
        endpointsOf(context).length,
      );
      const endpoint = {
        ...(context.body as WebhookEndpointInput),
        id: id(),
        organizationId: context.user.organizationId,
        mode: context.mode,
        enabled: true,
        createdAt: now(),
        stoppedAt: null,
      };
      context.data.webhookEndpoints.push(endpoint);
      return { status: 201, data: { ...endpoint, secret: newSecret() } };
    },
  ],
  [
    'PATCH',
    /^\/dashboard\/webhooks\/endpoints\/([^/]+)$/,
    (context) => {
      const endpoint = findEndpoint(context, context.params[0]);
      const change = context.body as { enabled?: boolean };
      if (change.enabled !== undefined) {
        endpoint.stoppedAt = change.enabled ? null : now();
      }
      return { data: Object.assign(endpoint, change) };
    },
  ],
  [
    'POST',
    /^\/dashboard\/webhooks\/endpoints\/([^/]+)\/rotate$/,
    (context) => ({
      data: {
        ...findEndpoint(context, context.params[0]),
        secret: newSecret(),
      },
    }),
  ],
  [
    'DELETE',
    /^\/dashboard\/webhooks\/endpoints\/([^/]+)$/,
    (context) => {
      const endpoint = findEndpoint(context, context.params[0]);
      const { data } = context;
      data.webhookEndpoints = data.webhookEndpoints.filter(
        (item) => item !== endpoint,
      );
      return { status: 204 };
    },
  ],
  [
    'GET',
    /^\/dashboard\/webhooks\/deliveries$/,
    (context) =>
      pageOf(
        wanted(deliveriesFor(context, endpointsOf(context)), context.query),
        context.query,
      ),
  ],
];
