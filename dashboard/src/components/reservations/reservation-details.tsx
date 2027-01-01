'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { ReservationSnacks } from '@/components/concessions/reservation-snacks';
import { Poster } from '@/components/movies/poster';
import { SEAT_NAMES } from '@/components/screens/seat-canvas';
import { SEAT_FILL, SeatMap } from '@/components/screens/seat-map';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { CopyButton } from '@/components/shared/copy-button';
import { Field } from '@/components/shared/field';
import { LoadError } from '@/components/shared/load-error';
import { NotInMode } from '@/components/shared/not-in-mode';
import { TextLink } from '@/components/shared/text-link';
import { PrintTickets } from '@/components/tickets/print-tickets';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { useLocation } from '@/hooks/use-locations';
import { menuKey } from '@/hooks/use-concessions';
import { reservationsKey, useReservation } from '@/hooks/use-reservations';
import { useSession } from '@/hooks/use-session';
import {
  showtimeSeatsKey,
  showtimesKey,
  useShowtime,
  useShowtimeSeats,
} from '@/hooks/use-showtimes';
import { canManage } from '@/lib/access';
import { api } from '@/lib/api';
import { ApiError } from '@/lib/api-client';
import { errorMessage } from '@/lib/errors';
import { formatMoney } from '@/lib/money';
import { canRefund, REFUND_REASONS, STATUS_LABELS } from '@/lib/reservations';
import { formatMoment } from '@/lib/schedule';
import { seatName } from '@/lib/seat-picking';
import { useModeStore } from '@/lib/store';
import { timeIn } from '@/lib/time-zones';
import type {
  Location,
  Refund,
  Reservation,
  ShowtimeView,
  Ticket as SeatTicket,
} from '@/lib/types';
import { cn } from '@/lib/utils';
import { Status } from './status';

interface Props {
  reservation: Reservation;
  showtime: ShowtimeView;
  location: Location;
}

const REFUND_PROGRESS: Record<Refund['status'], string> = {
  pending:
    'Paystack is sending the money back. It can take up to 10 business days to arrive.',
  processing:
    'Paystack is sending the money back. It can take up to 10 business days to arrive.',
  needs_attention:
    'Paystack needs the customer’s bank details. Finish this refund in your Paystack dashboard.',
  processed: 'The money has been returned.',
  failed:
    'The refund didn’t go through, so the money is still in your Paystack balance. Try it again.',
};

function RefundButton({
  reservation,
  locationId,
}: {
  reservation: Reservation;
  locationId: string;
}) {
  const mode = useModeStore((state) => state.mode);
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const { id, total, currency, channel, refund, showtimeId, concessions } =
    reservation;
  const money = formatMoney(total, currency);

  const send = useMutation({
    mutationFn: () =>
      api.reservations.refund(mode, id, note.trim() || undefined),
    onSuccess: async () => {
      setOpen(false);
      toast.success(`${money} refunded`);
      await Promise.all(
        [
          reservationsKey(mode),
          showtimesKey(mode),
          showtimeSeatsKey(mode, showtimeId),
          menuKey(mode, locationId),
        ].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      );
    },
  });

  return (
    <ConfirmDialog
      trigger={
        <Button variant="destructive">
          {refund ? 'Try the refund again' : 'Refund'}
        </Button>
      }
      title={`Refund ${money}?`}
      description={
        channel === 'box_office'
          ? 'This was bought at the counter, so hand the money back there. The tickets stop working and the seats go back on sale. This can’t be undone.'
          : 'The money goes back the way it was paid, through Paystack. The tickets stop working and the seats go back on sale. This can’t be undone.'
      }
      action={`Refund ${money}`}
      dismiss="Keep it"
      error={send.error ? errorMessage(send.error) : undefined}
      pending={send.isPending}
      open={open}
      onOpenChange={(isOpen) => {
        send.reset();
        setOpen(isOpen);
      }}
      onConfirm={() => send.mutate()}
    >
      {concessions?.collectedAt && (
        <p className="rounded-lg bg-secondary px-4 py-3">
          They’ve already collected their snacks. The refund still includes the{' '}
          {formatMoney(concessions.total, currency)} paid for them.
        </p>
      )}
      <Field label="Reason" hint="Optional. Only your team sees it.">
        <Textarea
          rows={2}
          maxLength={500}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
      </Field>
    </ConfirmDialog>
  );
}

const noticeFor = ({ reservation, showtime, location }: Props) => {
  const { status, channel, refund, expiresAt } = reservation;
  if (refund) {
    return `${REFUND_REASONS[refund.reason]}. ${REFUND_PROGRESS[refund.status]}`;
  }
  if (status === 'pending' && expiresAt) {
    return `The seats are held until ${timeIn(location.timezone, new Date(expiresAt))} while they pay.`;
  }
  if (status === 'expired') {
    return 'It wasn’t paid for in time, so the seats went back on sale.';
  }
  if (status === 'cancelled') {
    return 'It was cancelled before it was paid for. The seats are back on sale.';
  }
  if (showtime.status === 'cancelled') {
    return channel === 'box_office'
      ? 'This showtime was cancelled, so the tickets don’t work. It was bought at the counter: refund it when the customer comes back.'
      : 'This showtime was cancelled, so the tickets don’t work. The refund starts by itself.';
  }
  return null;
};

/** The whole reservation as one ticket. Its stub is torn off once it's no longer good. */
function TicketCard({ reservation, showtime, location }: Props) {
  const { code, status, seats, tickets, total, currency } = reservation;
  const { movie, screen, startsAt } = showtime;
  const isOver = status !== 'confirmed' && status !== 'pending';
  const labels = (seats.length ? seats : tickets.map(({ seat }) => seat)).map(
    seatName,
  );

  return (
    <article className="flex max-w-4xl flex-col [--notch:14px] sm:flex-row">
      <div className="relative flex min-w-0 flex-1 gap-5 rounded-t-xl bg-card p-5 max-sm:tear-bottom sm:gap-7 sm:rounded-l-xl sm:rounded-tr-none sm:p-7 sm:tear-right">
        <Poster
          title={movie.title}
          url={movie.posterUrl}
          className={cn(
            'w-24 shrink-0 self-start sm:w-36',
            isOver && 'grayscale',
          )}
        />
        <div className="grid min-w-0 content-start gap-5">
          <div>
            <h2 className="type-heading text-2xl wrap-anywhere sm:text-4xl">
              {movie.title}
            </h2>
            <p className="mt-2 text-lg">
              <TextLink href={`/showtimes/${showtime.id}`}>
                {formatMoment(location.timezone, startsAt)}
              </TextLink>
            </p>
            <p className="text-muted-foreground">
              {screen.name}, {location.name}
            </p>
          </div>
          {labels.length > 0 && (
            <p>
              <span className="block text-sm text-muted-foreground">
                {labels.length === 1 ? 'Seat' : 'Seats'}
              </span>
              <span className="type-heading text-3xl">{labels.join(', ')}</span>
            </p>
          )}
        </div>
        {isOver && (
          <span className="stamp type-heading absolute bottom-9 left-4 -rotate-[8deg] rounded-md border-[3px] border-velvet bg-card/80 px-3 py-1 text-xl text-velvet sm:right-6 sm:bottom-5 sm:left-auto sm:text-3xl">
            {STATUS_LABELS[status]}
          </span>
        )}
      </div>
      <div
        className={cn(
          'flex shrink-0 flex-wrap items-center justify-between gap-4 rounded-b-xl border-dashed border-background bg-card p-5 transition-[translate,rotate,opacity] duration-700 ease-[cubic-bezier(0.3,1.4,0.5,1)] max-sm:border-t-2 max-sm:tear-top sm:w-60 sm:flex-col sm:flex-nowrap sm:items-start sm:rounded-r-xl sm:rounded-bl-none sm:border-l-2 sm:p-7 sm:tear-left',
          isOver &&
            'origin-top-left rotate-2 opacity-75 max-sm:translate-y-2 sm:translate-x-3 sm:rotate-3',
        )}
      >
        <div>
          <p className="text-sm text-muted-foreground">Code</p>
          <p className="type-heading text-2xl tracking-wide sm:text-3xl">
            {code}
          </p>
        </div>
        <div className="max-sm:text-right">
          <p className="text-sm text-muted-foreground">Total</p>
          <p className="text-xl font-semibold tabular-nums">
            {formatMoney(total, currency)}
          </p>
        </div>
        <CopyButton value={code} label="the reservation code" />
      </div>
    </article>
  );
}

function SeatTickets({ reservation, showtime, location }: Props) {
  const { tickets, status } = reservation;
  const isVoid = status !== 'confirmed' || showtime.status === 'cancelled';
  const state = ({ checkedInAt }: SeatTicket) =>
    checkedInAt
      ? `Used at ${timeIn(location.timezone, new Date(checkedInAt))}`
      : isVoid
        ? 'No longer works'
        : 'Not used yet';

  return (
    <section className="grid gap-5">
      <h2 className="type-heading text-3xl">
        {tickets.length} {tickets.length === 1 ? 'ticket' : 'tickets'}
      </h2>
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {tickets.map((ticket) => {
          const { type } = ticket.seat;
          const isTorn = Boolean(ticket.checkedInAt) || isVoid;
          return (
            <li key={ticket.id} className="flex">
              <span
                className={cn(
                  'stub tear-right type-heading grid w-20 shrink-0 place-items-center rounded-l-lg bg-card text-2xl',
                  isTorn && '-translate-x-1 -rotate-3 opacity-70',
                )}
              >
                {seatName(ticket.seat)}
              </span>
              <span className="tear-left min-w-0 flex-1 rounded-r-lg border-l-2 border-dashed border-background bg-card px-5 py-3">
                <span className="flex items-center gap-2 font-semibold">
                  <span
                    aria-hidden
                    className="size-2.5 rounded-[3px]"
                    style={{ backgroundColor: SEAT_FILL[type] }}
                  />
                  {SEAT_NAMES[type]}
                </span>
                <span className="block tracking-wide tabular-nums">
                  {ticket.code}
                </span>
                <span className="block text-sm text-muted-foreground">
                  {state(ticket)}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function TheirSeats({ reservation, showtime }: Omit<Props, 'location'>) {
  const { data } = useShowtimeSeats(showtime.id, true);
  const theirs = new Set(reservation.seats.map(({ id }) => id));

  return (
    <section className="grid gap-6 rounded-xl bg-card p-5 sm:p-8">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 className="type-heading text-3xl">See their seats</h2>
        <p className="text-muted-foreground">Highlighted seats are theirs.</p>
      </div>
      {data ? (
        <SeatMap
          layout={data}
          isFree={({ id }) => !theirs.has(id)}
          className="mx-auto max-h-96 w-full"
        />
      ) : (
        <Skeleton className="h-72" />
      )}
    </section>
  );
}

function Fact({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-w-0">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="font-semibold wrap-anywhere">{children}</dd>
    </div>
  );
}

function Details(props: Props) {
  const { reservation, showtime, location } = props;
  const { data: session } = useSession();
  if (!session?.organization) return null;

  const {
    status,
    customerName,
    customerEmail,
    customerPhone,
    channel,
    createdAt,
    refundedAt,
  } = reservation;
  const notice = noticeFor(props);
  const at = (moment: string) => formatMoment(location.timezone, moment);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-12">
      <div className="grid gap-7">
        <header className="grid gap-3">
          <TextLink href="/reservations" className="justify-self-start text-sm">
            All reservations
          </TextLink>
          <h1 className="unsqueeze type-heading text-4xl wrap-anywhere sm:text-6xl">
            {customerName ?? 'Counter sale'}
          </h1>
          <Status status={status} />
        </header>
        <TicketCard {...props} />
        {notice && (
          <p className="max-w-[65ch] justify-self-start rounded-lg bg-card px-4 py-3">
            {notice}
          </p>
        )}
        <dl className="flex flex-wrap gap-x-10 gap-y-4">
          {customerEmail && (
            <Fact label="Email">
              <TextLink href={`mailto:${customerEmail}`}>
                {customerEmail}
              </TextLink>
            </Fact>
          )}
          {customerPhone && (
            <Fact label="Phone">
              <TextLink href={`tel:${customerPhone.replace(/[^\d+]/g, '')}`}>
                {customerPhone}
              </TextLink>
            </Fact>
          )}
          <Fact
            label={
              channel === 'box_office'
                ? 'Booked at the counter'
                : 'Booked online'
            }
          >
            {at(createdAt)}
          </Fact>
          {refundedAt && <Fact label="Refunded">{at(refundedAt)}</Fact>}
        </dl>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          {status === 'confirmed' && showtime.status !== 'cancelled' && (
            <PrintTickets {...props} />
          )}
          {canManage(session.organization) && canRefund(reservation) && (
            <RefundButton reservation={reservation} locationId={location.id} />
          )}
          {customerEmail && (
            <TextLink
              href={`/reservations?q=${encodeURIComponent(customerEmail)}`}
            >
              Everything they’ve booked
            </TextLink>
          )}
        </div>
      </div>
      {reservation.tickets.length > 0 && <SeatTickets {...props} />}
      <ReservationSnacks
        reservation={reservation}
        timeZone={location.timezone}
        isCancelled={showtime.status === 'cancelled'}
      />
      {reservation.seats.length > 0 && showtime.status === 'published' && (
        <TheirSeats reservation={reservation} showtime={showtime} />
      )}
    </div>
  );
}

function WithShowtime({ reservation }: { reservation: Reservation }) {
  const showtime = useShowtime(reservation.showtimeId);
  const location = useLocation(showtime.data?.locationId ?? '');
  const failed = [showtime, location].find(({ error, data }) => error && !data);

  if (showtime.data && location.data) {
    return (
      <Details
        reservation={reservation}
        showtime={showtime.data}
        location={location.data}
      />
    );
  }
  return failed ? (
    <LoadError
      what="This reservation"
      error={failed.error!}
      onRetry={() => void failed.refetch()}
    />
  ) : (
    <Skeleton aria-busy className="h-96" />
  );
}

export function ReservationDetails({ id }: { id: string }) {
  const { data, error, refetch } = useReservation(id);

  if (data) return <WithShowtime reservation={data} />;
  if (error instanceof ApiError && error.status === 404) {
    return (
      <div className="grid gap-6">
        <TextLink href="/reservations" className="justify-self-start text-sm">
          All reservations
        </TextLink>
        <NotInMode what="reservations" />
      </div>
    );
  }
  return error ? (
    <LoadError
      what="This reservation"
      error={error}
      onRetry={() => void refetch()}
    />
  ) : (
    <Skeleton aria-busy className="h-96" />
  );
}
