'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { Poster } from '@/components/movies/poster';
import { SEAT_NAMES } from '@/components/screens/seat-canvas';
import { SEAT_FILL, SeatMap } from '@/components/screens/seat-map';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { Link } from '@/components/shared/link';
import { LoadingButton } from '@/components/shared/loading-button';
import { TextLink } from '@/components/shared/text-link';
import { Button, buttonVariants } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useNow } from '@/hooks/use-now';
import { reservationsKey } from '@/hooks/use-reservations';
import { useSession } from '@/hooks/use-session';
import {
  showtimeSeatsKey,
  showtimesKey,
  useShowtimeSeats,
} from '@/hooks/use-showtimes';
import { canManage } from '@/lib/access';
import { api } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { formatMoney } from '@/lib/money';
import { formatDate, localDate } from '@/lib/schedule';
import { useModeStore } from '@/lib/store';
import { timeIn } from '@/lib/time-zones';
import { SEAT_TYPES, type Location, type ShowtimeView } from '@/lib/types';
import { cn } from '@/lib/utils';
import { ShowtimeLoader } from './showtime-loader';

const DONE = {
  publish: 'Showtime published',
  unpublish: 'Showtime is a draft again',
  cancel: 'Showtime cancelled',
};

function Actions({ showtime, now }: { showtime: ShowtimeView; now: number }) {
  const mode = useModeStore((state) => state.mode);
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const change = useMutation({
    mutationFn: (action: keyof typeof DONE) =>
      api.showtimes.change(mode, showtime.id, action),
    onSuccess: async (_, action) => {
      await queryClient.invalidateQueries({ queryKey: showtimesKey(mode) });
      void queryClient.invalidateQueries({ queryKey: reservationsKey(mode) });
      queryClient.removeQueries({
        queryKey: showtimeSeatsKey(mode, showtime.id),
      });
      setOpen(false);
      toast.success(DONE[action]);
    },
    onError: (error, action) => {
      if (action !== 'cancel') toast.error(errorMessage(error));
    },
  });

  const { id, status, startsAt, seats } = showtime;
  const isUpcoming = Date.parse(startsAt) > now;
  const isBooked = seats.sold + seats.held > 0;
  if (status === 'cancelled') return null;

  return (
    <div className="flex flex-wrap gap-3">
      {status === 'draft' && (
        <>
          {isUpcoming && (
            <LoadingButton
              loading={change.isPending && change.variables === 'publish'}
              onClick={() => change.mutate('publish')}
            >
              Publish
            </LoadingButton>
          )}
          <Link
            href={`/showtimes/${id}/edit`}
            className={cn(buttonVariants({ variant: 'outline' }))}
          >
            Edit
          </Link>
        </>
      )}
      {status === 'published' && isUpcoming && !isBooked && (
        <LoadingButton
          variant="outline"
          loading={change.isPending && change.variables === 'unpublish'}
          onClick={() => change.mutate('unpublish')}
        >
          Unpublish to edit
        </LoadingButton>
      )}
      <ConfirmDialog
        trigger={<Button variant="destructive">Cancel showtime</Button>}
        title="Cancel this showtime?"
        description={
          seats.sold
            ? `${seats.sold} ${seats.sold === 1 ? 'seat is' : 'seats are'} sold. Online payments are refunded for you, and counter sales are yours to refund. All the tickets stop working. This can’t be undone.`
            : 'Nobody can book it and the screen is free again. This can’t be undone.'
        }
        action="Cancel showtime"
        dismiss="Keep it"
        error={
          change.error && change.variables === 'cancel'
            ? errorMessage(change.error)
            : undefined
        }
        pending={change.isPending}
        open={open}
        onOpenChange={(isOpen) => {
          change.reset();
          setOpen(isOpen);
        }}
        onConfirm={() => change.mutate('cancel')}
      />
    </div>
  );
}

function Seats({ showtime }: { showtime: ShowtimeView }) {
  const { data } = useShowtimeSeats(showtime.id, true);
  const { sold, held, available } = showtime.seats;

  return (
    <section className="grid gap-6 rounded-xl bg-card p-5 sm:p-8">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 className="type-heading text-3xl">
          {sold} of {sold + held + available} seats sold
        </h2>
        <p className="text-muted-foreground">
          {held > 0 && `${held} on hold while people pay. `}
          Highlighted seats are taken.
        </p>
      </div>
      {data ? (
        <SeatMap
          layout={data}
          isFree={({ available: isAvailable }) => isAvailable}
          className="mx-auto max-h-[28rem] w-full"
        />
      ) : (
        <Skeleton className="h-72" />
      )}
      {sold + held > 0 && (
        <TextLink
          href={`/reservations?showtime=${showtime.id}`}
          className="justify-self-center"
        >
          See who booked
        </TextLink>
      )}
    </section>
  );
}

function Details({
  showtime,
  location,
}: {
  showtime: ShowtimeView;
  location: Location;
}) {
  const { data: session } = useSession();
  const now = useNow();
  if (!session?.organization) return null;

  const { movie, screen, startsAt, endsAt, status, prices, currency } =
    showtime;
  const date = localDate(location.timezone, new Date(startsAt));
  const time = (at: string) => timeIn(location.timezone, new Date(at));

  return (
    <div className="grid gap-12">
      <div className="grid gap-6">
        <TextLink
          href={`/showtimes?${new URLSearchParams({ location: location.id, date })}`}
          className="justify-self-start text-sm"
        >
          {formatDate(date, { weekday: 'long', day: 'numeric', month: 'long' })}
        </TextLink>
        <article className="flex flex-col gap-8 sm:flex-row sm:gap-12">
          <Poster
            title={movie.title}
            url={movie.posterUrl}
            className="w-36 shrink-0 self-start sm:w-56"
          />
          <div className="grid min-w-0 content-start gap-6">
            <div className="grid gap-3">
              <h1 className="unsqueeze type-heading text-4xl wrap-anywhere sm:text-6xl">
                {time(startsAt)}
              </h1>
              <p className="text-xl font-semibold">
                <TextLink href={`/movies/${movie.id}`}>{movie.title}</TextLink>
              </p>
              <p className="text-muted-foreground">
                {screen.name} at {location.name}, ends at {time(endsAt)}
              </p>
            </div>
            {status !== 'published' && (
              <p className="justify-self-start rounded-lg bg-card px-4 py-3 text-sm">
                {status === 'cancelled'
                  ? 'This showtime was cancelled.'
                  : Date.parse(startsAt) > now
                    ? 'This is a draft. Customers can’t see it until you publish it.'
                    : 'This draft’s start time has passed. Edit it to pick a new one.'}
              </p>
            )}
            <dl className="flex flex-wrap gap-x-8 gap-y-3">
              {SEAT_TYPES.filter((type) => prices[type] !== undefined).map(
                (type) => (
                  <div key={type}>
                    <dt className="flex items-center gap-2 text-sm text-muted-foreground">
                      <span
                        aria-hidden
                        className="size-2.5 rounded-[3px]"
                        style={{ backgroundColor: SEAT_FILL[type] }}
                      />
                      {SEAT_NAMES[type]}
                    </dt>
                    <dd className="font-semibold tabular-nums">
                      {prices[type]
                        ? formatMoney(prices[type], currency)
                        : 'Free'}
                    </dd>
                  </div>
                ),
              )}
            </dl>
            {status === 'published' && Date.parse(endsAt) > now && (
              <Link
                href={`/box-office?showtime=${showtime.id}`}
                className={cn(buttonVariants(), 'justify-self-start')}
              >
                Sell tickets
              </Link>
            )}
            {canManage(session.organization) && (
              <Actions showtime={showtime} now={now} />
            )}
          </div>
        </article>
      </div>
      {status === 'published' && <Seats showtime={showtime} />}
    </div>
  );
}

export function ShowtimeDetails({ id }: { id: string }) {
  return (
    <ShowtimeLoader id={id}>
      {(showtime, location) => (
        <Details showtime={showtime} location={location} />
      )}
    </ShowtimeLoader>
  );
}
