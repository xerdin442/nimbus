'use client';

import { Search } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Meter } from '@/components/billing/usage';
import { Loaded, SettingsPage } from '@/components/settings/section';
import { Link } from '@/components/shared/link';
import { LoadingButton } from '@/components/shared/loading-button';
import { StatusDot } from '@/components/shared/status-dot';
import { Input } from '@/components/ui/input';
import { usePlatformCinemas } from '@/hooks/use-platform';
import { cinemaStatus, owesPayment } from '@/lib/platform-cinemas';
import { formatDay } from '@/lib/schedule';
import type { PlatformCinemaSummary } from '@/lib/types';
import { cn } from '@/lib/utils';
import { ARRIVES, turnDelay } from './rows';

const TYPING_MS = 250;
const PAGE_SIZE = 20;

function CinemaRow({
  cinema: { id, name, subscription, tickets },
  turn,
}: {
  cinema: PlatformCinemaSummary;
  turn: number;
}) {
  const { tone, label } = cinemaStatus(subscription);

  return (
    <li className={ARRIVES} style={turnDelay(turn)}>
      <Link
        href={`/platform/cinemas/${id}`}
        className="group grid items-center gap-x-8 gap-y-3 rounded-md py-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1.2fr)]"
      >
        <span className="min-w-0">
          <span className="block text-lg font-semibold wrap-anywhere underline-offset-4 group-hover:underline">
            {name}
          </span>
          <span className="block text-muted-foreground">
            {subscription ? subscription.plan.name : 'Never had a plan'}
          </span>
        </span>
        <span>
          <StatusDot tone={tone} label={label} />
          {owesPayment(subscription) && subscription.graceEndsAt && (
            <span className="block text-sm text-muted-foreground">
              {subscription.status === 'past_due' ? 'Has until' : 'Since'}{' '}
              {formatDay(subscription.graceEndsAt)}
            </span>
          )}
        </span>
        <span className="grid gap-2 sm:col-span-full lg:col-span-1">
          <span className="text-sm text-muted-foreground tabular-nums">
            {tickets.used.toLocaleString('en')} of{' '}
            {tickets.limit.toLocaleString('en')} tickets this month
          </span>
          <Meter
            used={tickets.used}
            limit={tickets.limit}
            turn={Math.min(turn, 12)}
            className="h-2"
          />
        </span>
      </Link>
    </li>
  );
}

export function Cinemas() {
  const search = useSearchParams().get('q') ?? '';
  const [text, setText] = useState(search);
  // Kept in the address, so opening one and coming back finds the same list.
  useEffect(() => {
    const next = text.trim();
    if (next === search) return;
    const timer = setTimeout(
      () =>
        window.history.replaceState(
          null,
          '',
          next
            ? `?${new URLSearchParams({ q: next })}`
            : window.location.pathname,
        ),
      TYPING_MS,
    );
    return () => clearTimeout(timer);
  }, [text, search]);
  const list = usePlatformCinemas(search);

  return (
    <SettingsPage
      title="Cinemas"
      intro="Everyone who has signed up, starting with those who owe a payment. You see their plan and how much of it they use, not their bookings or customers."
    >
      <div className="grid gap-6">
        <div className="relative max-w-md">
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            type="search"
            aria-label="Find a cinema"
            placeholder="Search by name"
            autoComplete="off"
            spellCheck={false}
            value={text}
            onChange={({ target }) => setText(target.value)}
            className="pl-11"
          />
        </div>
        <Loaded query={list} what="The cinemas">
          {({ pages }) => {
            const { total } = pages[0].meta;
            return (
              <div
                aria-busy={list.isPlaceholderData}
                className={cn(
                  'grid gap-3 transition-opacity',
                  list.isPlaceholderData && 'opacity-50',
                )}
              >
                <p
                  role="status"
                  className="text-sm text-muted-foreground tabular-nums"
                >
                  {total
                    ? `${total.toLocaleString('en')} ${total === 1 ? 'cinema' : 'cinemas'}`
                    : search
                      ? 'No cinema has this name.'
                      : 'No cinema has signed up yet.'}
                </p>
                {total > 0 && (
                  <ul className="divide-y border-y">
                    {pages
                      .flatMap(({ data }) => data)
                      .map((cinema, index) => (
                        <CinemaRow
                          key={cinema.id}
                          cinema={cinema}
                          turn={index % PAGE_SIZE}
                        />
                      ))}
                  </ul>
                )}
                {list.hasNextPage && (
                  <LoadingButton
                    variant="outline"
                    className="mt-2 justify-self-center"
                    loading={list.isFetchingNextPage}
                    onClick={() => void list.fetchNextPage()}
                  >
                    Show more
                  </LoadingButton>
                )}
              </div>
            );
          }}
        </Loaded>
      </div>
    </SettingsPage>
  );
}
