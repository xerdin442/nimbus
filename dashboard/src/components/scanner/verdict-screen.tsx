'use client';

import { Check, Hand, X } from 'lucide-react';
import { SEAT_NAMES } from '@/components/screens/seat-canvas';
import { TextLink } from '@/components/shared/text-link';
import { Button } from '@/components/ui/button';
import { formatMoment } from '@/lib/schedule';
import { seatName } from '@/lib/seat-picking';
import type { Tone, Verdict } from '@/lib/tickets';
import type { ScannedTicket } from '@/lib/types';
import { cn } from '@/lib/utils';

const LOOKS: Record<Tone, { Icon: typeof Check; className: string }> = {
  go: { Icon: Check, className: 'bg-admit text-white' },
  wait: { Icon: Hand, className: 'bg-tungsten text-[#0d2b2f]' },
  stop: { Icon: X, className: 'bg-refuse text-white' },
};

/** A good ticket loses its stub. Any other stays whole and is stamped. */
function DoorTicket({
  ticket: { seat, movieTitle, screenName, startsAt, customerName },
  timeZone,
  stamp,
}: {
  ticket: ScannedTicket;
  timeZone: string;
  stamp?: string;
}) {
  return (
    <div
      data-mode="test"
      className={cn(
        'relative flex w-full max-w-md text-left text-foreground',
        stamp ? 'mb-7' : 'pr-6',
      )}
    >
      <div className="grid min-w-0 flex-1 content-center gap-1 rounded-l-xl bg-card px-4 py-4 tear-right sm:px-5">
        <p className="type-heading text-xl wrap-anywhere sm:text-2xl">
          {movieTitle}
        </p>
        <p className="text-sm">
          {formatMoment(timeZone, startsAt)}
          <br />
          {screenName}
          {customerName && `, ${customerName}`}
        </p>
      </div>
      <div
        className={cn(
          'grid min-w-28 shrink-0 content-center justify-items-center gap-1 rounded-r-xl border-l-2 border-dashed border-background bg-card px-4 py-4 tear-left sm:min-w-36',
          !stamp && 'torn',
        )}
      >
        <p className="type-heading text-5xl sm:text-6xl">{seatName(seat)}</p>
        <p className="text-center text-sm text-muted-foreground">
          {SEAT_NAMES[seat.type]}
        </p>
      </div>
      {stamp && (
        <p className="absolute inset-x-0 -bottom-8 grid place-items-center">
          <span className="stamp type-heading -rotate-6 rounded-md border-4 border-destructive bg-card px-3 py-1 text-3xl text-destructive">
            {stamp}
          </span>
        </p>
      )}
    </div>
  );
}

/** Whether to let someone in, readable at arm's length. It fills the whole screen on phones. */
export function VerdictScreen({
  verdict: { tone, title, detail, stamp },
  ticket,
  timeZone,
  onDone,
  onRetry,
}: {
  verdict: Verdict;
  ticket?: ScannedTicket;
  timeZone: string;
  onDone: () => void;
  onRetry?: () => void;
}) {
  const { Icon, className } = LOOKS[tone];

  return (
    <div
      className={cn(
        'verdict z-50 flex flex-col items-center justify-center gap-6 overflow-y-auto p-6 text-center max-sm:fixed max-sm:inset-0 sm:absolute sm:inset-0',
        className,
      )}
    >
      <div role="alert" className="grid w-full justify-items-center gap-6">
        <div className="grid justify-items-center gap-2">
          <Icon
            aria-hidden
            strokeWidth={3}
            className="pop size-16 sm:size-14"
          />
          <p className="type-heading text-5xl sm:text-6xl">{title}</p>
          {detail && <p className="max-w-[36ch] text-lg">{detail}</p>}
        </div>
        {ticket && (
          <DoorTicket ticket={ticket} timeZone={timeZone} stamp={stamp} />
        )}
      </div>
      <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-3">
        <Button
          size="lg"
          className="bg-white text-[#0d2b2f] hover:bg-white/85"
          onClick={onRetry ?? onDone}
        >
          {onRetry ? 'Try again' : 'Next ticket'}
        </Button>
        {ticket && tone !== 'go' && (
          <TextLink
            href={`/reservations?q=${ticket.reservationCode}`}
            className="text-current decoration-current"
          >
            See the reservation
          </TextLink>
        )}
      </div>
    </div>
  );
}
