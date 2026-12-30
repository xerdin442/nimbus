import type {
  CustomLimit,
  PlanEntitlements,
  PlatformCinemaSummary,
  PlatformCinemaView,
} from '@/lib/types';
import {
  countsOf,
  fullLimitsOf,
  planLimitsOf,
  subscriptionOf,
  ticketsOf,
} from './billing';
import type { MockCinema } from './cinemas';
import { type Context, MockError, now, pageOf, type Route } from './context';
import { record, signedIn, superAdminOnly } from './platform';

const MAX_WAIT_MS = 30 * 24 * 60 * 60_000;

type AnyCinema = Pick<
  MockCinema,
  'id' | 'name' | 'slug' | 'billing' | 'customLimits'
>;

const cinemasOf = ({ data }: Context): AnyCinema[] => [
  ...data.organizations,
  ...data.platform.cinemas,
];

export const findCinema = (
  context: Context,
  cinemaId = context.params[0],
): AnyCinema => {
  const found = cinemasOf(context).find(({ id }) => id === cinemaId);
  if (!found) throw new MockError(404, 'NotFound', 'Cinema not found');
  return found;
};

const summary = (cinema: AnyCinema): PlatformCinemaSummary => ({
  id: cinema.id,
  name: cinema.name,
  slug: cinema.slug,
  subscription: subscriptionOf(cinema),
  tickets: ticketsOf(cinema.billing, fullLimitsOf(cinema)),
});

const view = ({ data }: Context, cinema: AnyCinema): PlatformCinemaView => {
  const { tickets, ...rest } = summary(cinema);
  const organization = data.organizations.find(({ id }) => id === cinema.id);
  const counts = organization
    ? countsOf(data, organization)
    : data.platform.cinemas.find(({ id }) => id === cinema.id)!.counts;
  return {
    ...rest,
    billingEmail: cinema.billing.email,
    usage: { ...counts, tickets },
    planLimits: planLimitsOf(cinema),
    customLimits: cinema.customLimits,
  };
};

const owes = ({ billing: { subscription } }: AnyCinema) =>
  subscription?.status === 'past_due' || subscription?.status === 'suspended';

export const platformCinemaRoutes: Route<Context>[] = [
  [
    'GET',
    /^\/platform\/cinemas$/,
    signedIn((context) => {
      const search = (context.query.get('search') ?? '').trim().toLowerCase();
      const page = pageOf(
        cinemasOf(context)
          .filter(({ name, slug }) =>
            [name, slug].some((text) => text.toLowerCase().includes(search)),
          )
          .sort(
            (a, b) =>
              Number(owes(b)) - Number(owes(a)) || a.name.localeCompare(b.name),
          ),
        context.query,
      );
      return { ...page, data: (page.data as AnyCinema[]).map(summary) };
    }),
  ],
  [
    'GET',
    /^\/platform\/cinemas\/([^/]+)$/,
    signedIn((context) => ({ data: view(context, findCinema(context)) })),
  ],
  [
    'PUT',
    /^\/platform\/cinemas\/([^/]+)\/limits$/,
    superAdminOnly((context, me) => {
      const cinema = findCinema(context);
      const { limits, reason } = context.body as {
        limits: Partial<PlanEntitlements>;
        reason: string;
      };
      const before = cinema.customLimits;
      const next = Object.entries(limits).map(([key, value]): CustomLimit => {
        const same = before.find(
          (limit) => limit.key === key && limit.value === value,
        );
        return (
          same ?? {
            key: key as CustomLimit['key'],
            value,
            reason,
            setBy: me.email,
            updatedAt: now(),
          }
        );
      });
      if (
        next.length !== before.length ||
        next.some((limit) => !before.includes(limit))
      ) {
        cinema.customLimits = next;
        record(context, 'cinema.limits_changed', cinema.name, me.email, {
          reason,
        });
      }
      return { data: view(context, cinema) };
    }),
  ],
  [
    'POST',
    /^\/platform\/cinemas\/([^/]+)\/extend-grace-period$/,
    superAdminOnly((context, me) => {
      const cinema = findCinema(context);
      const { until } = context.body as { until: string };
      const { subscription } = cinema.billing;
      const wait = Date.parse(until) - Date.now();
      if (!(wait > 0) || wait > MAX_WAIT_MS) {
        throw new MockError(
          400,
          'BadRequest',
          'Choose a time in the next 30 days',
        );
      }
      if (!subscription || !owes(cinema)) {
        throw new MockError(409, 'subscription_current', 'Nothing is owed');
      }
      const from = subscription.graceEndsAt;
      if (from && until <= from) {
        throw new MockError(409, 'grace_already_longer', 'Already longer');
      }
      Object.assign(subscription, { status: 'past_due', graceEndsAt: until });
      record(
        context,
        'cinema.payment_deadline_extended',
        cinema.name,
        me.email,
        {
          from,
          to: until,
        },
      );
      return { data: view(context, cinema) };
    }),
  ],
];
