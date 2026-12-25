'use client';

import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { RECENT_DAYS } from '@/lib/reports';
import type { DateRange } from '@/lib/types';

/** While a year is typed the field passes through dates like 0002-12-25. */
const EARLIEST = '2000-01-01';
/** Stops the year at four digits. */
const LATEST = '9999-12-31';

function DateField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (date: string) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);

  return (
    <label className="grid items-center gap-x-2.5 gap-y-1 text-muted-foreground sm:flex">
      {label}
      <Input
        type="date"
        required
        className="h-10 text-sm font-semibold text-foreground sm:w-40"
        min={EARLIEST}
        max={LATEST}
        value={draft ?? value}
        onChange={({ target }) => {
          setDraft(target.value);
          if (target.value >= EARLIEST) onChange(target.value);
        }}
        onBlur={() => setDraft(null)}
      />
    </label>
  );
}

/** Days back from today, or any two dates. */
export function RangePicker({
  range: { startDate, endDate },
  days,
  onDays,
  onDates,
}: {
  range: DateRange;
  /** Null when two dates were picked. */
  days: number | null;
  onDays: (days: number) => void;
  onDates: (range: DateRange) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
      <div role="group" aria-label="Recent days" className="flex gap-1.5">
        {RECENT_DAYS.map((count) => (
          <button
            key={count}
            type="button"
            aria-pressed={count === days}
            onClick={() => onDays(count)}
            className="h-10 cursor-pointer rounded-lg px-4 font-semibold outline-none hover:bg-secondary focus-visible:ring-3 focus-visible:ring-ring/50 aria-pressed:bg-primary aria-pressed:text-primary-foreground"
          >
            {count} days
          </button>
        ))}
      </div>
      <div className="grid w-full grid-cols-2 gap-3 sm:flex sm:w-auto sm:gap-4">
        <DateField
          label="From"
          value={startDate}
          onChange={(date) =>
            onDates({
              startDate: date,
              endDate: date > endDate ? date : endDate,
            })
          }
        />
        <DateField
          label="To"
          value={endDate}
          onChange={(date) =>
            onDates({
              startDate: date < startDate ? date : startDate,
              endDate: date,
            })
          }
        />
      </div>
    </div>
  );
}
