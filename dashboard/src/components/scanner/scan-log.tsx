import { timeIn } from '@/lib/time-zones';
import { seatName } from '@/lib/seat-picking';
import type { Tone } from '@/lib/tickets';
import { cn } from '@/lib/utils';
import type { Scan } from './ticket-scanner';

const LATEST = 12;
const DOTS: Record<Tone, string> = {
  go: 'bg-admit',
  wait: 'bg-tungsten',
  stop: 'bg-refuse',
};

/** What this device has scanned since the page was opened. */
export function ScanLog({
  scans,
  timeZone,
}: {
  scans: Scan[];
  timeZone: string;
}) {
  const letIn = scans.filter(({ verdict }) => verdict.tone === 'go').length;

  return (
    <section className="grid gap-4">
      <h2 className="flex items-baseline gap-2">
        <span key={letIn} className="pop type-heading text-5xl tabular-nums">
          {letIn}
        </span>
        <span className="text-lg">let in from here</span>
      </h2>
      {scans.length ? (
        <ol className="grid gap-1.5">
          {scans.slice(0, LATEST).map(({ id, at, verdict, ticket }) => (
            <li
              key={id}
              className="flex items-baseline gap-3 rounded-lg bg-card px-3 py-2.5"
            >
              <span
                aria-hidden
                className={cn('size-2.5 rounded-full', DOTS[verdict.tone])}
              />
              <span className="min-w-0 flex-1">
                <span className="font-semibold">
                  {ticket && `${seatName(ticket.seat)}, `}
                  {verdict.title}
                </span>
                {ticket && (
                  <span className="block truncate text-sm text-muted-foreground">
                    {ticket.movieTitle}
                  </span>
                )}
              </span>
              <span className="text-sm text-muted-foreground tabular-nums">
                {timeIn(timeZone, new Date(at))}
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-muted-foreground">
          Tickets you scan show up here until you leave this page.
        </p>
      )}
    </section>
  );
}
