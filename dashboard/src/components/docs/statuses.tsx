import { cn } from '@/lib/utils';

const STATUSES = [
  {
    status: 'pending',
    how: 'You reserve seats',
    meaning: 'Held while the customer pays.',
    place: 'sm:max-xl:row-span-3 sm:max-xl:content-center',
  },
  {
    status: 'confirmed',
    how: 'The customer pays',
    meaning: 'Sold. The tickets are ready.',
  },
  {
    status: 'refunded',
    how: 'Staff refund it, or the showtime is cancelled',
    meaning: 'The tickets stop working at the door.',
  },
  {
    status: 'expired',
    how: 'The hold runs out',
    meaning: 'The seats are back on sale.',
    place: 'sm:col-start-2',
  },
  {
    status: 'cancelled',
    how: 'You cancel before payment',
    meaning: 'The seats are back on sale.',
    place: 'sm:col-start-2',
  },
];

/** Reads left to right: what a reservation starts as, and what it can turn into. */
export function Statuses() {
  return (
    <ol className="grid gap-4 sm:grid-cols-3">
      {STATUSES.map(({ status, how, meaning, place }) => (
        <li
          key={status}
          className={cn(
            'grid content-start gap-2 rounded-xl bg-card p-5',
            place,
          )}
        >
          <p className="text-sm text-muted-foreground">{how}</p>
          <p>
            <code
              className={cn(
                'text-lg font-semibold',
                status === 'confirmed' && 'text-tungsten',
              )}
            >
              {status}
            </code>
          </p>
          <p className="text-[0.9375rem]">{meaning}</p>
        </li>
      ))}
    </ol>
  );
}
