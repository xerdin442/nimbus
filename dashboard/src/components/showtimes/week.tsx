'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { IconButton } from '@/components/shared/icon-button';
import { Button } from '@/components/ui/button';
import { addDays, formatDate, weekOf } from '@/lib/schedule';
import { cn } from '@/lib/utils';

/** Picks a day, a week at a time. */
export function Week({
  date,
  today,
  onChange,
}: {
  date: string;
  today: string;
  onChange: (date: string) => void;
}) {
  return (
    <div className="grid gap-3">
      <div className="flex items-center gap-1">
        <h2 className="mr-auto text-xl font-semibold">
          {date === today && 'Today, '}
          {formatDate(date, { weekday: 'long', day: 'numeric', month: 'long' })}
        </h2>
        {date !== today && (
          <Button variant="ghost" onClick={() => onChange(today)}>
            Today
          </Button>
        )}
        <IconButton
          variant="ghost"
          label="Week before"
          onClick={() => onChange(addDays(date, -7))}
        >
          <ChevronLeft />
        </IconButton>
        <IconButton
          variant="ghost"
          label="Week after"
          onClick={() => onChange(addDays(date, 7))}
        >
          <ChevronRight />
        </IconButton>
      </div>
      <div role="group" aria-label="Day" className="grid grid-cols-7 gap-1">
        {weekOf(date).map((day) => (
          <button
            key={day}
            type="button"
            aria-pressed={day === date}
            aria-label={formatDate(day, {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
            })}
            onClick={() => onChange(day)}
            className={cn(
              'relative grid cursor-pointer justify-items-center rounded-lg py-2 outline-none hover:bg-secondary focus-visible:ring-3 focus-visible:ring-ring/50',
              day < today && 'text-muted-foreground',
              day === date &&
                'bg-primary text-primary-foreground hover:bg-primary',
            )}
          >
            <span className="text-xs">
              {formatDate(day, { weekday: 'short' })}
            </span>
            <span className="text-lg font-semibold tabular-nums">
              {Number(day.slice(-2))}
            </span>
            {day === today && (
              <span
                aria-hidden
                className="absolute top-1.5 right-1.5 size-1.5 rounded-full bg-velvet"
              />
            )}
          </button>
        ))}
      </div>
    </div>
  );
}
