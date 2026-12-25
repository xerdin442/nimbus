import { Poster } from '@/components/poster';
import type { Showtime } from '@/lib/types';
import { cn } from '@/lib/utils';

export interface TicketDetails {
  movie: Pick<Showtime['movie'], 'title' | 'posterUrl'>;
  when?: string;
  screen?: string;
  seats?: string[];
  total?: string;
}

function Detail({
  label,
  value,
  empty = '–',
}: {
  label: string;
  value?: string;
  empty?: string;
}) {
  return (
    <span className="block min-w-0">
      <span className="block text-xs text-muted-foreground">{label}</span>
      <span
        // The key lands each new value on the ticket.
        key={value}
        className={cn(
          'block',
          value ? 'land font-semibold' : 'text-muted-foreground',
        )}
      >
        {value ?? empty}
      </span>
    </span>
  );
}

/** The poster side. Spans, because the finished ticket is a button. */
export function TicketFront({
  movie,
  when,
  screen,
  seats = [],
  total,
}: TicketDetails) {
  return (
    <>
      <span className="ticket-top block p-3 pb-3.5">
        <Poster
          title={movie.title}
          url={movie.posterUrl}
          className="aspect-auto h-full"
        />
      </span>
      <span className="ticket-stub grid grid-cols-[minmax(0,1fr)_auto] content-start gap-x-4 gap-y-3 px-6 pt-5 text-[0.95rem] leading-snug">
        <Detail label="When" value={when} empty="Pick a time" />
        <Detail label="Screen" value={screen} />
        <Detail
          label={seats.length === 1 ? 'Seat' : 'Seats'}
          value={seats.length ? seats.join(', ') : undefined}
          empty={when ? 'Pick your seats' : '–'}
        />
        <Detail label="Total" value={total} />
      </span>
    </>
  );
}

/** The ticket that fills in as someone books. */
export function Ticket({
  className,
  ...details
}: TicketDetails & { className?: string }) {
  return (
    <div aria-hidden className={cn('ticket', className)}>
      <div className="paper ticket-shape">
        <TicketFront {...details} />
      </div>
    </div>
  );
}
