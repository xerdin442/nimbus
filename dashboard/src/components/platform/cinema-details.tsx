'use client';

import { Meter } from '@/components/billing/usage';
import {
  Facts,
  Loaded,
  Section,
  SettingsPage,
} from '@/components/settings/section';
import { StatusDot } from '@/components/shared/status-dot';
import { TextLink } from '@/components/shared/text-link';
import {
  usePlatformCinema,
  usePlatformPlans,
  usePlatformSession,
} from '@/hooks/use-platform';
import {
  EVERY,
  priceOf,
  RESOURCES,
  subscriptionText,
  ticketsResetOn,
} from '@/lib/billing';
import { cinemaStatus, owesPayment } from '@/lib/platform-cinemas';
import { COUNTS, FEATURES } from '@/lib/platform-plans';
import { formatDay } from '@/lib/schedule';
import type {
  CustomLimit,
  PlanEntitlements,
  PlatformCinemaView,
} from '@/lib/types';
import { cn } from '@/lib/utils';
import { ChangeLimits } from './custom-limits';
import { ExtendDeadline } from './extend-deadline';
import { ago, ARRIVES, turnDelay } from './rows';

const number = (value: number) => value.toLocaleString('en');
const show = (value: number | boolean) =>
  typeof value === 'number' ? number(value) : value ? 'Yes' : 'No';

function Plan({
  cinema,
  canEdit,
}: {
  cinema: PlatformCinemaView;
  canEdit: boolean;
}) {
  const { subscription, billingEmail } = cinema;
  const { data: plans } = usePlatformPlans();
  const { tone, label } = cinemaStatus(subscription);
  const price = subscription && priceOf(subscription.plan);
  const pending = plans?.find(({ id }) => id === subscription?.pendingPlanId);

  return (
    <Section
      title="Plan"
      aside={
        canEdit &&
        owesPayment(subscription) && (
          <ExtendDeadline cinema={cinema} subscription={subscription} />
        )
      }
    >
      <div className="grid gap-1">
        <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          {subscription && (
            <span className="text-lg font-semibold wrap-anywhere">
              {subscription.plan.name}
            </span>
          )}
          <StatusDot tone={tone} label={label} />
        </p>
        <p>
          {subscription
            ? subscriptionText(subscription, pending)
            : 'They can use test mode, but can’t sell live tickets yet.'}
        </p>
      </div>
      {subscription && (
        <Facts
          items={[
            ...(price
              ? ([
                  ['Price', `${price} ${EVERY[subscription.plan.interval]}`],
                ] as [string, string][])
              : []),
            ['Billing email', billingEmail ?? 'Not set'],
            ['On a plan since', formatDay(subscription.startedAt)],
          ]}
        />
      )}
    </Section>
  );
}

function Use({
  cinema: { usage, subscription },
  limits,
}: {
  cinema: PlatformCinemaView;
  limits: PlanEntitlements;
}) {
  const { tickets } = usage;
  const rows = [
    {
      key: 'tickets',
      label: 'Live tickets this month',
      used: tickets.used,
      limit: tickets.limit,
    },
    ...RESOURCES.map(({ key, label, count }) => ({
      key,
      label,
      used: count(usage),
      limit: limits[key],
    })),
  ];

  return (
    <Section title="What they’re using">
      <ul className="grid gap-5">
        {rows.map(({ key, label, used, limit }, index) => (
          <li key={key} className="grid gap-2">
            <span className="flex items-baseline justify-between gap-4">
              <span className="font-semibold">{label}</span>
              <span className="text-sm text-muted-foreground tabular-nums">
                {number(used)} of {number(limit)}
                {used >= limit && ', full'}
              </span>
            </span>
            <Meter used={used} limit={limit} turn={index} className="h-2" />
          </li>
        ))}
      </ul>
      {subscription && (
        <p className="text-sm text-muted-foreground">
          The ticket count starts again{' '}
          {formatDay(ticketsResetOn(tickets, subscription.startedAt))}. Sales
          stop at {number(tickets.hardStop)}.
        </p>
      )}
    </Section>
  );
}

function LimitRow({
  label,
  plan,
  custom,
  turn,
}: {
  label: string;
  plan: number | boolean;
  custom?: CustomLimit;
  turn: number;
}) {
  return (
    <li
      className={cn(
        'flex items-baseline justify-between gap-x-6 py-3',
        ARRIVES,
      )}
      style={turnDelay(turn)}
    >
      <span className="min-w-0">
        <span className={custom && 'font-semibold'}>{label}</span>
        {custom && (
          <span className="block text-sm wrap-anywhere text-muted-foreground">
            {custom.reason}
            <span className="block">
              Set by {custom.setBy} {ago(custom.updatedAt)}
            </span>
          </span>
        )}
      </span>
      <span className="shrink-0 text-right tabular-nums">
        <span className={custom && 'font-semibold'}>
          {show(custom ? custom.value : plan)}
        </span>
        {custom && (
          <span className="block text-sm text-muted-foreground">
            {show(plan)} in the plan
          </span>
        )}
      </span>
    </li>
  );
}

function Limits({
  cinema,
  limits,
  canEdit,
}: {
  cinema: PlatformCinemaView;
  limits: PlanEntitlements;
  canEdit: boolean;
}) {
  const { planLimits, customLimits, subscription } = cinema;
  const customOf = (key: CustomLimit['key']) =>
    customLimits.find((limit) => limit.key === key);
  // Theirs first, since that's what sets this cinema apart.
  const rows = [...COUNTS, ...FEATURES].sort(
    (a, b) => Number(!customOf(a.key)) - Number(!customOf(b.key)),
  );
  const hasPlan = subscription && subscription.status !== 'cancelled';

  return (
    <Section
      title="Limits"
      aside={canEdit && <ChangeLimits cinema={cinema} limits={limits} />}
    >
      <p className="text-muted-foreground">
        {customLimits.length
          ? `${customLimits.length} set for this cinema. The rest come from ${hasPlan ? 'its plan' : 'Basic'}.`
          : hasPlan
            ? 'All of them come from its plan.'
            : 'Cinemas without a plan get Basic’s limits.'}
      </p>
      <ul className="-mt-2 divide-y">
        {rows.map(({ key, label }, index) => (
          <LimitRow
            key={key}
            label={label}
            plan={planLimits[key]}
            custom={customOf(key)}
            turn={index}
          />
        ))}
      </ul>
    </Section>
  );
}

function Details({
  cinema,
  canEdit,
}: {
  cinema: PlatformCinemaView;
  canEdit: boolean;
}) {
  const limits: PlanEntitlements = {
    ...cinema.planLimits,
    ...Object.fromEntries(
      cinema.customLimits.map(({ key, value }) => [key, value]),
    ),
  };

  return (
    <SettingsPage
      title={cinema.name}
      intro={
        canEdit
          ? undefined
          : 'Only the super admin can change limits or give more time to pay.'
      }
    >
      <div className="grid gap-12 lg:grid-cols-2 lg:gap-16">
        <div className="grid content-start gap-12">
          <Plan cinema={cinema} canEdit={canEdit} />
          <Use cinema={cinema} limits={limits} />
        </div>
        <Limits cinema={cinema} limits={limits} canEdit={canEdit} />
      </div>
    </SettingsPage>
  );
}

export function CinemaDetails({ id }: { id: string }) {
  const { data: session } = usePlatformSession();
  const query = usePlatformCinema(id);
  if (!session) return null;

  return (
    <div className="grid gap-5">
      <TextLink href="/platform/cinemas" className="justify-self-start text-sm">
        All cinemas
      </TextLink>
      <Loaded query={query} what="This cinema">
        {(cinema) => <Details cinema={cinema} canEdit={session.isSuperAdmin} />}
      </Loaded>
    </div>
  );
}
