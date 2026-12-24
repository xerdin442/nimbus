'use client';

import { Printer } from 'lucide-react';
import { createPortal } from 'react-dom';
import { SEAT_NAMES } from '@/components/screens/seat-canvas';
import { Button } from '@/components/ui/button';
import { useSession } from '@/hooks/use-session';
import { formatMoney } from '@/lib/money';
import { formatMoment } from '@/lib/schedule';
import { seatName } from '@/lib/seat-picking';
import type { Location, Reservation, ShowtimeView } from '@/lib/types';
import { QrCode } from './qr-code';

/** Prints a reservation's tickets in plain black, for paper or a receipt printer. */
export function PrintTickets({
  reservation,
  showtime,
  location,
}: {
  reservation: Reservation;
  showtime: ShowtimeView;
  location: Location;
}) {
  const { data: session } = useSession();
  const { tickets, livemode, code, currency } = reservation;

  return (
    <>
      <Button variant="outline" onClick={() => window.print()}>
        <Printer />
        {tickets.length === 1 ? 'Print ticket' : 'Print tickets'}
      </Button>
      {createPortal(
        <div className="print-sheet hidden text-black print:block">
          {tickets.map((ticket) => (
            <section
              key={ticket.id}
              className="flex max-w-[80mm] break-inside-avoid flex-col gap-3 border-b-2 border-dashed border-black py-5"
            >
              <p className="text-sm font-semibold">
                {session?.organization?.name}
                {!livemode && ' (test ticket, not valid)'}
              </p>
              <p className="type-heading text-2xl">{showtime.movie.title}</p>
              <p>
                {formatMoment(location.timezone, showtime.startsAt)}
                <br />
                {showtime.screen.name}, {location.name}
              </p>
              <p>
                <span className="type-heading text-4xl">
                  {seatName(ticket.seat)}
                </span>{' '}
                {SEAT_NAMES[ticket.seat.type]},{' '}
                {formatMoney(showtime.prices[ticket.seat.type] ?? 0, currency)}
              </p>
              <QrCode
                value={ticket.qrToken}
                label={`Ticket for seat ${seatName(ticket.seat)}`}
                className="w-[42mm]"
              />
              <p className="text-sm">
                Ticket {ticket.code}
                <br />
                Reservation {code}
              </p>
            </section>
          ))}
        </div>,
        document.body,
      )}
    </>
  );
}
