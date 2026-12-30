import {
  daysUntil,
  EVERY,
  isLive,
  planName,
  priceOf,
  punchCard,
  TIER_NAMES,
} from '@/lib/billing';
import { formatDay } from '@/lib/schedule';
import type { Plan, Subscription, SubscriptionStatus } from '@/lib/types';
import { cn } from '@/lib/utils';

const PUNCH_MS = 45;

/** For the stub, when there are no days to count. */
const SEALS: Record<SubscriptionStatus, string> = {
  active: 'Paid',
  past_due: 'Unpaid',
  suspended: 'On hold',
  cancelled: 'Ended',
};

const statusOf = (
  {
    status,
    plan,
    currentPeriodEnd,
    nextPaymentDate,
    graceEndsAt,
    cancelAtPeriodEnd,
    isDiscontinued,
  }: Subscription,
  pending: Plan | undefined,
): string => {
  const end = currentPeriodEnd && formatDay(currentPeriodEnd);
  switch (status) {
    case 'past_due':
      return graceEndsAt
        ? `Payment missed. Everything keeps working until ${formatDay(graceEndsAt)}.`
        : 'Payment missed.';
    case 'suspended':
      return 'Not paid for, so live sales are off.';
    case 'cancelled':
      return end ? `Ended ${end}.` : 'This plan has ended.';
  }
  if (pending) {
    return planName(pending) === planName(plan)
      ? `Switches to the ${isDiscontinued ? 'current plan' : 'new price'} on ${end}.`
      : `Moves to ${planName(pending)} on ${end}.`;
  }
  if (cancelAtPeriodEnd || isDiscontinued)
    return `Ends ${end} and won’t renew.`;
  const price = priceOf(plan);
  return nextPaymentDate
    ? `Renews ${formatDay(nextPaymentDate)}${price ? ` for ${price}` : ''}.`
    : 'Paid for and running.';
};

/** The plan as a season pass, with a hole punched for each day that has gone by. */
export function SeasonPass({
  subscription,
  pending,
  now,
}: {
  subscription: Subscription;
  /** The plan it moves to next. */
  pending?: Plan;
  now: number;
}) {
  const { plan } = subscription;
  const isOn = isLive(subscription);
  const card =
    subscription.status === 'active'
      ? punchCard(subscription, new Date(now))
      : null;
  const days =
    subscription.status === 'past_due' && subscription.graceEndsAt
      ? daysUntil(subscription.graceEndsAt, now)
      : card?.daysLeft;
  const price = priceOf(plan);
  const paper = isOn ? 'bg-tungsten text-[#0d2b2f]' : 'bg-card';

  return (
    <section
      aria-label="Your plan"
      className="flex max-w-4xl [--notch:12px] max-sm:flex-col"
    >
      <div
        className={cn(
          'grid flex-1 content-between gap-8 p-6 max-sm:rounded-t-2xl max-sm:tear-bottom sm:rounded-l-2xl sm:p-8 sm:tear-right',
          paper,
        )}
      >
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-2">
          <h2 className="type-heading text-7xl sm:text-8xl">
            {TIER_NAMES[plan.tier]}
          </h2>
          {price && (
            <p className="text-lg font-semibold">
              {price} {EVERY[plan.interval]}
            </p>
          )}
        </div>
        {card && (
          <div aria-hidden className="flex flex-wrap gap-1.5">
            {Array.from({ length: card.holes }, (_, i) => (
              <span
                key={i}
                className="size-3.5 rounded-full inset-ring-2 inset-ring-[#0d2b2f]/25"
              >
                {i < card.punched && (
                  <span
                    className="punch block size-full rounded-full bg-background"
                    style={{ animationDelay: `${i * PUNCH_MS}ms` }}
                  />
                )}
              </span>
            ))}
          </div>
        )}
        <p className="font-semibold">{statusOf(subscription, pending)}</p>
      </div>
      <div
        className={cn(
          'flex items-center justify-center border-dashed p-6 text-center max-sm:gap-3 max-sm:rounded-b-2xl max-sm:border-t-2 max-sm:tear-top sm:w-44 sm:flex-col sm:rounded-r-2xl sm:border-l-2 sm:tear-left',
          paper,
          isOn ? 'border-[#0d2b2f]/30' : 'border-input',
        )}
      >
        {days !== undefined ? (
          <>
            <span className="type-heading text-5xl tabular-nums sm:text-7xl">
              {days}
            </span>
            <span className="font-semibold">
              {days === 1 ? 'day' : 'days'} {card ? 'left' : 'to pay'}
            </span>
          </>
        ) : (
          <span className="type-heading text-3xl">
            {SEALS[subscription.status]}
          </span>
        )}
      </div>
    </section>
  );
}
