'use client';

import { ReservationSnacks } from '@/components/concessions/reservation-snacks';
import { Poster, posterPalette } from '@/components/movies/poster';
import { SEAT_NAMES } from '@/components/screens/seat-canvas';
import { TextLink } from '@/components/shared/text-link';
import { PrintTickets } from '@/components/tickets/print-tickets';
import { QrCode } from '@/components/tickets/qr-code';
import { Button } from '@/components/ui/button';
import { formatMoney } from '@/lib/money';
import { formatMoment } from '@/lib/schedule';
import { seatName } from '@/lib/seat-picking';
import type { Location, ShowtimeView } from '@/lib/types';
import type { Sale } from './till';

/** The sale is done: change first, then the tickets feeding out one after another. */
export function Sold({
  sale: { reservation, change },
  showtime,
  location,
  onSellAgain,
  onNewSale,
}: {
  sale: Sale;
  showtime: ShowtimeView;
  location: Location;
  onSellAgain: () => void;
  onNewSale: () => void;
}) {
  const { id, code, tickets, total, currency } = reservation;
  const { movie, screen, startsAt } = showtime;
  const palette = posterPalette(movie.title);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-10">
      <header className="grid gap-5">
        <h1 className="unsqueeze type-heading text-4xl sm:text-6xl">
          {change > 0
            ? `Give back ${formatMoney(change, currency)}`
            : `${tickets.length} ${tickets.length === 1 ? 'ticket' : 'tickets'} sold`}
        </h1>
        <p className="text-lg text-muted-foreground">
          {formatMoney(total, currency)} for {movie.title}. The reservation code
          is{' '}
          <TextLink href={`/reservations/${id}`} className="tracking-wide">
            {code}
          </TextLink>
          .
        </p>
        <div className="flex flex-wrap gap-3">
          {/* Ready for Enter, so the next customer isn't kept waiting. */}
          <Button autoFocus onClick={onNewSale}>
            New sale
          </Button>
          <Button variant="outline" onClick={onSellAgain}>
            Sell more for this showing
          </Button>
          <PrintTickets
            reservation={reservation}
            showtime={showtime}
            location={location}
          />
        </div>
      </header>
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(13.5rem,1fr))] gap-x-6 gap-y-10">
        {tickets.map((ticket, index) => (
          <li key={ticket.id} className="mx-auto w-full max-w-64">
            <div
              aria-hidden
              className="relative z-10 h-2.5 rounded-full bg-foreground"
            />
            <div className="-mt-1 overflow-hidden px-3">
              <article
                className="printed bg-card [--notch:10px]"
                style={{ '--turn': index } as React.CSSProperties}
              >
                <div
                  className="flex items-end gap-3 p-4 pt-6"
                  style={{
                    backgroundColor: palette.paper,
                    color: palette.title,
                  }}
                >
                  <p className="type-heading min-w-0 flex-1 text-xl wrap-anywhere">
                    {movie.title}
                  </p>
                  {movie.posterUrl && (
                    <Poster
                      title={movie.title}
                      url={movie.posterUrl}
                      className="w-12 shrink-0"
                    />
                  )}
                </div>
                <div className="grid gap-3 p-4 pb-5 tear-bottom">
                  <p className="flex items-baseline justify-between gap-3">
                    <span className="type-heading text-5xl">
                      {seatName(ticket.seat)}
                    </span>
                    <span className="text-right text-sm text-muted-foreground">
                      {SEAT_NAMES[ticket.seat.type]}
                    </span>
                  </p>
                  <p className="text-sm">
                    {formatMoment(location.timezone, startsAt)}
                    <br />
                    {screen.name}, {location.name}
                  </p>
                </div>
                <div className="grid justify-items-center gap-2 rounded-b-xl border-t-2 border-dashed border-background p-4 pt-5 tear-top">
                  <QrCode
                    value={ticket.qrToken}
                    label={`QR code for seat ${seatName(ticket.seat)}`}
                    className="w-full max-w-36 rounded-md"
                  />
                  <p className="text-sm font-semibold tracking-wide">
                    {ticket.code}
                  </p>
                </div>
              </article>
            </div>
          </li>
        ))}
      </ul>
      <ReservationSnacks
        reservation={reservation}
        timeZone={location.timezone}
      />
    </div>
  );
}
