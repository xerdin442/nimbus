import { Section } from '@/components/settings/section';
import { Link } from '@/components/shared/link';
import { isLive, RESOURCES, ticketsResetOn } from '@/lib/billing';
import { formatDay } from '@/lib/schedule';
import type { BillingOverview } from '@/lib/types';
import { cn } from '@/lib/utils';

export function Meter({
  used,
  limit,
  turn,
  className,
}: {
  used: number;
  limit: number;
  /** Meters fill one after another. */
  turn: number;
  className?: string;
}) {
  return (
    <div
      aria-hidden
      className={cn('overflow-hidden rounded-full bg-secondary', className)}
    >
      <div
        className={cn(
          'meter h-full rounded-full',
          used >= limit ? 'bg-velvet' : 'bg-tungsten',
        )}
        style={
          {
            width: `${Math.min(100, (used / limit) * 100)}%`,
            '--turn': turn,
          } as React.CSSProperties
        }
      />
    </div>
  );
}

const number = (value: number) => value.toLocaleString('en');

/** What the plan allows, and how much of it is taken. */
export function Usage({
  overview: { usage, entitlements, subscription },
}: {
  overview: BillingOverview;
}) {
  const { tickets } = usage;

  return (
    <Section title="What you’re using">
      {isLive(subscription) && (
        <div className="grid gap-3">
          <p className="flex flex-wrap items-baseline gap-x-3">
            <span className="type-heading text-5xl tabular-nums sm:text-6xl">
              {number(tickets.used)}
            </span>
            <span>of {number(tickets.limit)} live tickets this month</span>
          </p>
          <Meter
            used={tickets.used}
            limit={tickets.limit}
            turn={0}
            className="h-4"
          />
          <p className="max-w-[64ch] text-sm text-muted-foreground">
            The count starts again{' '}
            {formatDay(ticketsResetOn(tickets, subscription.startedAt))}. If you
            exceed your limit, sales continue until you reach{' '}
            {number(tickets.hardStop)} tickets.
          </p>
        </div>
      )}
      <ul className="grid gap-x-12 gap-y-1 sm:grid-cols-2">
        {RESOURCES.map(({ key, label, href, count }, i) => {
          const used = count(usage);
          const limit = entitlements[key];
          return (
            <li key={key}>
              <Link
                href={href}
                className="group grid gap-2 rounded-md py-3 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <span className="flex items-baseline justify-between gap-4">
                  <span className="font-semibold underline-offset-4 group-hover:underline">
                    {label}
                  </span>
                  <span className="text-sm text-muted-foreground tabular-nums">
                    {used} of {limit}
                    {used >= limit && ', full'}
                  </span>
                </span>
                <Meter used={used} limit={limit} turn={i + 1} className="h-2" />
              </Link>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}
