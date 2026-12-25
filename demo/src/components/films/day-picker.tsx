import { formatDate } from '@/lib/time';
import { cn } from '@/lib/utils';

export function DayPicker({
  dates,
  selected,
  onSelect,
}: {
  dates: string[];
  selected: string;
  onSelect: (date: string) => void;
}) {
  return (
    <div
      role="group"
      aria-label="Day"
      className="no-scrollbar -mx-4 mt-7 flex gap-1.5 overflow-x-auto px-4 py-1 sm:-mx-1 sm:px-1"
    >
      {dates.map((date, i) => (
        <button
          key={date}
          type="button"
          aria-pressed={date === selected}
          aria-label={formatDate(date, {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
          })}
          onClick={() => onSelect(date)}
          className={cn(
            'min-w-15.5 shrink-0 cursor-pointer rounded-lg px-2 py-2.5 text-sm leading-tight font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring',
            date === selected
              ? 'bg-foreground text-background'
              : 'hover:bg-secondary',
          )}
        >
          {i ? formatDate(date, { weekday: 'short' }) : 'Today'}
          <b className="type-heading block pt-0.5 text-xl">
            {formatDate(date, { day: 'numeric' })}
          </b>
        </button>
      ))}
    </div>
  );
}
