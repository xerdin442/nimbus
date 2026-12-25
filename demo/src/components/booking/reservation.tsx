'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Header, Page } from '@/components/header';
import { LoadingButton } from '@/components/loading-button';
import { Notice } from '@/components/notice';
import { FinishedTicket } from '@/components/ticket/finished-ticket';
import { Button } from '@/components/ui/button';
import { api, ApiError, errorMessage } from '@/lib/api-client';
import { goToPayment } from '@/lib/checkout';
import { formatMoney } from '@/lib/money';
import { IS_MOCK } from '@/lib/site';
import { seatName } from '@/lib/seat-picking';
import { formatCountdown, formatStart, SECOND_MS } from '@/lib/time';
import type { Location, Reservation, Showtime } from '@/lib/types';

const POLL_MS = 1.5 * SECOND_MS;
/** Paystack usually tells Nimbus within seconds. After this, stop promising. */
const PATIENCE_MS = 45 * SECOND_MS;

export function ReservationPage({ id }: { id: string }) {
  const hasPaid = useSearchParams().has('paid');
  const reservation = useQuery({
    queryKey: ['reservation', id],
    queryFn: () => api.reservation(id),
    refetchInterval: ({ state }) =>
      state.data?.status === 'pending' ? POLL_MS : false,
  });
  const status = reservation.data?.status;
  const isOpen = status === 'pending' || status === 'confirmed';
  const showtimeId = reservation.data?.showtimeId;
  const showtime = useQuery({
    queryKey: ['showtime', showtimeId],
    queryFn: () => api.showtime(showtimeId!),
    // A cancelled showing can't be looked up, and a closed booking doesn't need it.
    enabled: isOpen,
  });
  const locations = useQuery({
    queryKey: ['locations'],
    queryFn: api.locations,
  });
  const location = locations.data?.find(
    ({ id }) => id === showtime.data?.locationId,
  );
  const failed = [reservation, showtime, locations].filter(
    ({ isError, data }) => isError && !data,
  );

  return (
    <Page>
      <Header />
      <main>
        {reservation.error instanceof ApiError &&
        reservation.error.status === 404 ? (
          <Notice title="We can’t find that booking">
            Check the link, or look for your tickets in your email.
          </Notice>
        ) : reservation.data && !isOpen ? (
          <Closed reservation={reservation.data} />
        ) : failed.length ? (
          <Notice
            title="We can’t show your booking right now"
            onRetry={() => failed.forEach(({ refetch }) => refetch())}
          >
            If you’ve paid, your tickets are safe and will be in your email.
          </Notice>
        ) : reservation.data && showtime.data && location ? (
          <Outcome
            reservation={reservation.data}
            showtime={showtime.data}
            location={location}
            hasPaid={hasPaid}
          />
        ) : (
          <Printing label="Finding your booking" />
        )}
      </main>
    </Page>
  );
}

function Outcome({
  reservation,
  showtime,
  location,
  hasPaid,
}: {
  reservation: Reservation;
  showtime: Showtime;
  location: Location;
  hasPaid: boolean;
}) {
  const [isLate, setIsLate] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setIsLate(true), PATIENCE_MS);
    return () => clearTimeout(timer);
  }, []);

  if (reservation.status === 'confirmed') {
    return (
      <FinishedTicket
        tickets={reservation.tickets}
        cinema={location.name}
        details={{
          movie: showtime.movie,
          when: formatStart(showtime.startsAt, location.timezone),
          screen: showtime.screen.name,
          seats: reservation.seats.map(seatName),
          total: formatMoney(reservation.total, reservation.currency),
        }}
      >
        <Booked reservation={reservation} />
      </FinishedTicket>
    );
  }
  return hasPaid && !isLate ? (
    <Printing label="Confirming your payment" />
  ) : (
    <Unpaid reservation={reservation} mayHavePaid={hasPaid} />
  );
}

function Closed({ reservation }: { reservation: Reservation }) {
  return reservation.status === 'refunded' ? (
    <Notice title="This booking was refunded">
      Its tickets no longer work. The money goes back the way you paid.
    </Notice>
  ) : (
    <Notice
      title="These seats were let go"
      href={`/showtimes/${reservation.showtimeId}`}
      action="Pick seats again"
    >
      The booking wasn’t paid for, so its seats are on sale again. If a payment
      did go through, it will be refunded.
    </Notice>
  );
}

function Booked({ reservation }: { reservation: Reservation }) {
  const firstName = reservation.customerName?.trim().split(/\s+/)[0];
  return (
    <>
      <h1 className="type-heading text-4xl wrap-anywhere sm:text-5xl lg:text-7xl">
        You’re booked{firstName && `, ${firstName}`}.
      </h1>
      <p className="mt-4 max-w-prose text-lg wrap-anywhere">
        {IS_MOCK
          ? 'On a real booking, the tickets are emailed too.'
          : `${reservation.tickets.length === 1 ? 'Your ticket is' : 'Your tickets are'} also in your inbox at ${reservation.customerEmail}.`}{' '}
        <Link
          href="/"
          className="rounded-sm font-semibold underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring"
        >
          Book another film
        </Link>
      </p>
    </>
  );
}

/** A blank ticket, while the real one is on its way. */
function Printing({ label }: { label: string }) {
  return (
    <div className="grid place-items-center pb-8 md:min-h-[44rem]">
      <div className="ticket [--w:264px] sm:[--w:300px]">
        <div className="ticket-shape bg-night">
          <p role="status" className="ticket-top grid place-items-center p-8">
            <span className="type-heading w-full text-center text-2xl">
              {label}
              <span
                aria-hidden
                className="mt-6 block h-1.5 overflow-hidden rounded-full bg-secondary"
              >
                <span className="ticket-progress block size-full rounded-full bg-primary" />
              </span>
            </span>
          </p>
          <div className="ticket-stub" />
        </div>
      </div>
    </div>
  );
}

function Unpaid({
  reservation: { id, showtimeId, expiresAt, seats, total, currency },
  mayHavePaid,
}: {
  reservation: Reservation;
  mayHavePaid: boolean;
}) {
  const router = useRouter();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), SECOND_MS);
    return () => clearInterval(timer);
  }, []);

  const pay = useMutation({
    mutationFn: async () => goToPayment(router, await api.checkout(id)),
  });
  const letGo = useMutation({
    mutationFn: () => api.cancel(id),
    onSettled: () => router.push(`/showtimes/${showtimeId}`),
  });

  return (
    <div className="max-w-2xl py-10">
      <h1 className="type-heading text-4xl sm:text-5xl">
        {mayHavePaid
          ? 'We haven’t heard from Paystack yet'
          : 'Your seats are waiting'}
      </h1>
      <p className="mt-5 text-lg">
        {mayHavePaid
          ? 'If you’ve paid, stay here or check your email. Your tickets will come to both. If you haven’t, you still can.'
          : `${seats.map(seatName).join(', ')} ${seats.length === 1 ? 'is' : 'are'} yours once you’ve paid.`}
      </p>
      <p className="mt-6 inline-block rounded-full bg-night px-4 py-2 font-semibold tabular-nums">
        Held for {formatCountdown(Date.parse(expiresAt!) - now)}
      </p>
      {pay.isError && (
        <p role="alert" className="mt-5 font-semibold text-destructive">
          {errorMessage(pay.error)}
        </p>
      )}
      <div className="mt-6 flex flex-wrap gap-3">
        <LoadingButton
          size="lg"
          loading={pay.isPending || pay.isSuccess}
          onClick={() => pay.mutate()}
        >
          Pay {formatMoney(total, currency)}
        </LoadingButton>
        {!mayHavePaid && (
          <Button
            size="lg"
            variant="outline"
            disabled={letGo.isPending}
            onClick={() => letGo.mutate()}
          >
            Pick other seats
          </Button>
        )}
      </div>
    </div>
  );
}
