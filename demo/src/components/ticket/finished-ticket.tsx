'use client';

import { useMemo, useRef, useState } from 'react';
import { SEAT_NAMES } from '@/components/booking/seat-shape';
import { Button } from '@/components/ui/button';
import { qrPath } from '@/lib/qr';
import { seatName } from '@/lib/seat-picking';
import type { Ticket as TicketType } from '@/lib/types';
import { cn } from '@/lib/utils';
import { TicketFront, type TicketDetails } from './ticket';

/** Layers between the two faces, which give the card its thickness. */
const EDGE = [-4, -3, -2, -1, 0, 1, 2, 3, 4];
const HALF_TURN = 180;

/** Prints, spins once and lands on the QR code. After that a tap turns it over. */
export function FinishedTicket({
  tickets,
  details,
  cinema,
  children,
}: {
  tickets: TicketType[];
  details: Required<TicketDetails>;
  cinema: string;
  /** What to say beside it, once it has landed. */
  children: React.ReactNode;
}) {
  const [index, setIndex] = useState(0);
  const [isNew, setIsNew] = useState(true);
  /** Odd half turns show the QR code. */
  const [halfTurns, setHalfTurns] = useState(1);
  const card = useRef<HTMLButtonElement>(null);
  const ticket = tickets[index];
  const showsCode = halfTurns % 2 === 1;

  const flip = () => {
    setIsNew(false);
    setHalfTurns(halfTurns + 1);
  };
  const show = (next: number) => {
    setIsNew(false);
    setIndex(next);
    // A whole turn for a new seat, ending on its code.
    setHalfTurns(halfTurns + (showsCode ? 2 : 1));
  };

  return (
    <div
      className={cn(
        'grid items-center gap-8 md:min-h-[44rem] md:grid-cols-2 md:gap-12',
        isNew && 'ticket-new',
      )}
    >
      <div className="relative grid place-items-center pb-8 perspective-[1300px]">
        <button
          ref={card}
          type="button"
          onClick={flip}
          aria-label={`Ticket for seat ${seatName(ticket.seat)}. Turn it over`}
          className="ticket ticket-spin block cursor-pointer rounded-xl text-left outline-none [--w:264px] focus-visible:ring-3 focus-visible:ring-ring sm:[--w:300px]"
          style={
            {
              '--turn': `${halfTurns * HALF_TURN}deg`,
            } as React.CSSProperties
          }
        >
          {EDGE.map((depth) => (
            <span
              key={depth}
              className="ticket-shape bg-night"
              style={{ transform: `translateZ(${depth}px)` }}
            />
          ))}
          <span aria-hidden className="paper ticket-shape ticket-front">
            <TicketFront {...details} />
          </span>
          <span className="paper ticket-shape ticket-back">
            <TicketBack ticket={ticket} details={details} cinema={cinema} />
          </span>
        </button>
        <div
          aria-hidden
          className="ticket-shadow absolute bottom-0 h-4 w-60 rounded-[50%] bg-black/25"
        />
      </div>
      <div>
        <div className="after-ticket">{children}</div>
        {tickets.length > 1 && (
          <div
            role="group"
            aria-label="Tickets"
            className="after-ticket mt-6 flex flex-wrap gap-2"
            style={{ '--i': 1 } as React.CSSProperties}
          >
            {tickets.map(({ id, seat }, i) => (
              <button
                key={id}
                type="button"
                aria-pressed={i === index}
                onClick={() => i !== index && show(i)}
                className={cn(
                  'type-heading h-12 min-w-14 cursor-pointer rounded-lg border-2 border-foreground px-3 text-lg outline-none focus-visible:ring-3 focus-visible:ring-ring',
                  i === index && 'bg-foreground text-background',
                )}
              >
                {seatName(seat)}
              </button>
            ))}
          </div>
        )}
        <Button
          size="lg"
          onClick={flip}
          className="after-ticket mt-6"
          style={{ '--i': 2 } as React.CSSProperties}
        >
          Turn it over
        </Button>
      </div>
    </div>
  );
}

function TicketBack({
  ticket: { seat, code, qrToken },
  details: { movie, when, screen },
  cinema,
}: {
  ticket: TicketType;
  details: Required<TicketDetails>;
  cinema: string;
}) {
  const qr = useMemo(() => qrPath(qrToken), [qrToken]);
  return (
    <>
      <span className="ticket-top flex flex-col px-6 pt-6 pb-4">
        <span className="type-heading line-clamp-4 text-3xl">
          {movie.title}
        </span>
        <span className="mt-3 leading-snug">
          <b className="font-semibold">{when}</b>
          <br />
          {cinema}
        </span>
        <span className="mt-auto flex items-end justify-between gap-4">
          <span className="type-heading text-8xl">{seatName(seat)}</span>
          <span className="pb-2 text-right leading-snug">
            {screen}
            <br />
            {SEAT_NAMES[seat.type]}
          </span>
        </span>
      </span>
      <span className="ticket-stub flex items-center gap-4 px-5 text-sm leading-snug text-muted-foreground">
        <svg
          viewBox={qr.viewBox}
          role="img"
          aria-label="QR code"
          shapeRendering="crispEdges"
          className="size-31 shrink-0 rounded-md bg-white text-black"
        >
          <path d={qr.path} fill="currentColor" />
        </svg>
        <span>
          Show this at the door
          <b className="mt-2 block font-semibold text-foreground">{code}</b>
        </span>
      </span>
    </>
  );
}
