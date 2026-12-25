'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Header, Page } from '@/components/header';
import { Notice } from '@/components/notice';
import { Poster } from '@/components/poster';
import { Ticket } from '@/components/ticket/ticket';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { goToPayment } from '@/lib/checkout';
import { api, ApiError, errorMessage } from '@/lib/api-client';
import { formatMoney } from '@/lib/money';
import { pluralize } from '@/lib/pluralize';
import { MAX_SEATS, seatName } from '@/lib/seat-picking';
import { formatStart, localDate, SECOND_MS } from '@/lib/time';
import type { Location, Seat, SeatMap, Showtime } from '@/lib/types';
import { DetailsForm } from './details-form';
import { PartySize } from './party-size';
import { SeatPicker } from './seat-picker';
import { SEAT_NAMES, SeatShape } from './seat-shape';

const REFRESH_MS = 20 * SECOND_MS;
const DEFAULT_PARTY = 2;

const backLink =
  'inline-flex items-center gap-1.5 rounded-sm py-3 font-semibold outline-none cursor-pointer focus-visible:ring-3 focus-visible:ring-ring [&>svg]:size-5';

export function Booking({ showtimeId }: { showtimeId: string }) {
  const showtime = useQuery({
    queryKey: ['showtime', showtimeId],
    queryFn: () => api.showtime(showtimeId),
  });
  const seats = useQuery({
    queryKey: ['seats', showtimeId],
    queryFn: () => api.seats(showtimeId),
    refetchInterval: REFRESH_MS,
  });
  const locations = useQuery({
    queryKey: ['locations'],
    queryFn: api.locations,
  });
  const location = locations.data?.find(
    ({ id }) => id === showtime.data?.locationId,
  );
  const failed = [showtime, seats, locations].filter(
    ({ isError, data }) => isError && !data,
  );
  const isMissing =
    failed.some(
      ({ error }) =>
        error instanceof ApiError && error.status < 500 && error.status >= 400,
    ) ||
    (showtime.data && locations.data && !location);

  return (
    <Page>
      <Header />
      <main>
        {isMissing ? (
          <Notice title="This showing isn’t on sale">
            It may have been moved or cancelled. Have a look at what else is on.
          </Notice>
        ) : failed.length ? (
          <Notice
            title="We can’t show the seats right now"
            onRetry={() => failed.forEach(({ refetch }) => refetch())}
          >
            Check your connection, or come back in a few minutes.
          </Notice>
        ) : showtime.data && seats.data && location ? (
          <Steps
            showtime={showtime.data}
            layout={seats.data}
            location={location}
          />
        ) : (
          <div role="status">
            <span className="sr-only">Loading the seats</span>
            <Skeleton className="mt-12 h-[36rem] max-w-3xl rounded-xl" />
          </div>
        )}
      </main>
    </Page>
  );
}

function Steps({
  showtime,
  layout,
  location,
}: {
  showtime: Showtime;
  layout: SeatMap;
  location: Location;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const heading = useRef<HTMLHeadingElement>(null);
  const [step, setStep] = useState<'seats' | 'details'>('seats');
  const [chosenIds, setChosenIds] = useState<string[]>([]);
  const [customer, setCustomer] = useState({ name: '', email: '' });
  /** One key per booking, so trying again can't hold a second set of seats. */
  const attempt = useRef({ booking: '', key: '' });

  const { movie, currency } = showtime;
  const free = layout.seats.filter(({ available }) => available).length;
  const [chosenParty, setChosenParty] = useState(DEFAULT_PARTY);
  const maxParty = Math.min(MAX_SEATS, free);
  const party = Math.max(1, Math.min(chosenParty, maxParty));

  // A seat someone else takes drops off the ticket.
  const picked = layout.seats.filter(
    ({ id, available }) => available && chosenIds.includes(id),
  );
  const missing = party - picked.length;
  const isReady = missing === 0;
  const total = formatMoney(
    picked.reduce((sum, { price }) => sum + price, 0),
    currency,
  );
  const names = picked.map(seatName);
  const when = formatStart(showtime.startsAt, location.timezone);
  const current = isReady ? step : 'seats';

  const goTo = (next: typeof step) => {
    setStep(next);
    window.scrollTo({ top: 0 });
  };
  const hasMoved = useRef(false);
  useEffect(() => {
    if (hasMoved.current) heading.current?.focus();
    hasMoved.current = true;
  }, [current]);

  const pay = useMutation({
    mutationFn: async (details: typeof customer) => {
      const input = {
        showtimeId: showtime.id,
        seatIds: picked.map(({ id }) => id),
        customer: details,
      };
      const booking = JSON.stringify(input);
      if (attempt.current.booking !== booking) {
        attempt.current = { booking, key: crypto.randomUUID() };
      }
      const { id } = await api.reserve(input, attempt.current.key);
      try {
        goToPayment(router, await api.checkout(id));
      } catch {
        // The seats are held now, so its own page offers another go at paying.
        router.push(`/bookings/${id}`);
      }
    },
    onError: (error) => {
      if (error instanceof ApiError && error.code === 'seats_unavailable') {
        setChosenIds([]);
        goTo('seats');
        queryClient.invalidateQueries({ queryKey: ['seats', showtime.id] });
      }
    },
  });

  const continueLabel = isReady
    ? 'Continue'
    : picked.length
      ? `Pick ${pluralize(missing, 'more seat')}`
      : `Pick ${pluralize(party, 'seat')}`;
  const continueButton = (className: string) => (
    <Button
      size="lg"
      disabled={!isReady}
      onClick={() => goTo('details')}
      className={className}
    >
      {continueLabel}
    </Button>
  );
  const problem = pay.isError && (
    <p
      role="alert"
      className="mb-4 rounded-lg bg-destructive/10 px-4 py-3 font-semibold text-destructive"
    >
      {errorMessage(pay.error)}
    </p>
  );

  if (!free) {
    return (
      <Notice
        title="This showing has sold out"
        href={`/?${new URLSearchParams({ cinema: location.id, film: movie.id })}`}
        action="See other times"
      />
    );
  }

  const home = `/?${new URLSearchParams({
    cinema: location.id,
    film: movie.id,
    date: localDate(showtime.startsAt, location.timezone),
  })}`;

  return (
    <div className="grid items-start gap-6 md:grid-cols-[minmax(0,1fr)_240px] lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-12">
      <div>
        {current === 'seats' ? (
          <Link href={home} className={backLink}>
            <ChevronLeft aria-hidden />
            {movie.title}
          </Link>
        ) : (
          <button
            type="button"
            onClick={() => goTo('seats')}
            className={backLink}
          >
            <ChevronLeft aria-hidden />
            Change seats
          </button>
        )}
        <section className="paper -mx-1.5 rounded-xl px-4 py-6 sm:mx-0 sm:p-7">
          {problem}
          {current === 'seats' ? (
            <>
              <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
                <h1
                  ref={heading}
                  tabIndex={-1}
                  className="type-heading text-3xl outline-none"
                >
                  Pick your seats
                </h1>
                <PartySize
                  value={party}
                  max={maxParty}
                  onChange={(size) => {
                    setChosenParty(size);
                    setChosenIds(picked.slice(0, size).map(({ id }) => id));
                  }}
                />
              </div>
              <SeatPicker
                layout={layout}
                picked={picked}
                party={party}
                posterUrl={movie.posterUrl}
                posterFocus={movie.posterFocus}
                onPick={(next) => {
                  pay.reset();
                  setChosenIds(next.map(({ id }) => id));
                }}
              />
              <SeatKey seats={layout.seats} currency={currency} />
            </>
          ) : (
            <>
              <h1
                ref={heading}
                tabIndex={-1}
                className="type-heading text-3xl outline-none"
              >
                Where should we send your {party === 1 ? 'ticket' : 'tickets'}?
              </h1>
              <div className="mt-5 flex items-center gap-4 border-y-2 border-dashed py-4 leading-snug md:hidden">
                <Poster
                  title={movie.title}
                  url={movie.posterUrl}
                  className="w-14 shrink-0 rounded-sm"
                />
                <p>
                  <b className="font-semibold">{movie.title}</b>
                  <br />
                  {when}
                  <br />
                  {names.join(', ')}
                </p>
              </div>
              <DetailsForm
                total={total}
                ticketCount={party}
                customer={customer}
                isPaying={pay.isPending || pay.isSuccess}
                onChange={setCustomer}
                onPay={(details) => pay.mutate(details)}
              />
            </>
          )}
        </section>
      </div>

      <aside className="hidden md:block">
        <Ticket
          movie={movie}
          when={when}
          screen={showtime.screen.name}
          seats={names}
          total={picked.length ? total : undefined}
          className="[--w:240px] lg:[--w:300px]"
        />
        {current === 'seats' && continueButton('mt-5 h-14 w-full')}
      </aside>

      {current === 'seats' && (
        <div className="sticky bottom-0 z-10 -mx-4 flex items-center gap-4 bg-night px-4 pt-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom))] md:hidden">
          <p className="min-w-0 flex-1 text-sm leading-snug">
            <b className="block text-lg">{picked.length ? total : when}</b>
            {picked.length ? names.join(', ') : showtime.screen.name}
          </p>
          {continueButton('')}
        </div>
      )}
    </div>
  );
}

function SeatKey({ seats, currency }: { seats: Seat[]; currency: string }) {
  const types = new Map(seats.map(({ type, price }) => [type, price]));
  return (
    <ul className="mt-4 flex flex-wrap justify-center gap-x-5 gap-y-2 text-sm">
      {[...types]
        .sort(([, a], [, b]) => a - b)
        .map(([type, price]) => (
          <li key={type} className="flex items-center gap-1.5">
            <svg viewBox="0 0 1 1" aria-hidden className="size-5.5">
              <SeatShape type={type} />
            </svg>
            {SEAT_NAMES[type]} {formatMoney(price, currency)}
          </li>
        ))}
      <li className="flex items-center gap-1.5">
        <svg viewBox="0 0 1 1" aria-hidden className="size-5.5 opacity-20">
          <SeatShape type="standard" />
        </svg>
        Taken
      </li>
    </ul>
  );
}
