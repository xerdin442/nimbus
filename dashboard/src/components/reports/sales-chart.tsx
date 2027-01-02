'use client';

import { useEffect, useRef, useState } from 'react';
import { formatMoney, formatShortMoney } from '@/lib/money';
import { axisTicks, formatRange, type Period, type Unit } from '@/lib/reports';
import { formatDate } from '@/lib/schedule';
import type { Currency } from '@/lib/types';
import { cn } from '@/lib/utils';

type Measure = 'income' | 'snacks' | 'ticketsSold';

const TITLES: Record<Unit, string> = {
  day: 'Day by day',
  week: 'Week by week',
  month: 'Month by month',
};
const MEASURES: { value: Measure; label: string }[] = [
  { value: 'income', label: 'Earned' },
  { value: 'snacks', label: 'Snacks' },
  { value: 'ticketsSold', label: 'Tickets' },
];
/** Up to this many columns each get a label. */
const LABEL_ALL = 14;
const LABELS = 5;
/** Labels nearer the right edge than this would stick out. */
const LABEL_LIMIT = 0.94;
/** Columns come up one after another, closer together when there are many. */
const TURN_MS = 90;
const ALL_TURNS_MS = 1700;

const ticketsText = (tickets: number) =>
  `${tickets.toLocaleString('en')} ${tickets === 1 ? 'ticket' : 'tickets'}`;

/** A column for each day, week or month. Picking one narrows the showings below. */
export function SalesChart({
  unit,
  periods,
  currency,
  today,
  picked,
  onPick,
}: {
  unit: Unit;
  periods: Period[];
  currency: Currency;
  today: string;
  /** The first day of the picked column. */
  picked: string | null;
  onPick: (period: Period | null) => void;
}) {
  const [measure, setMeasure] = useState<Measure>('income');
  const [pointed, setPointed] = useState<number | null>(null);
  const [focused, setFocused] = useState(periods.length - 1);
  const [isSeen, setSeen] = useState(false);
  const plot = useRef<HTMLDivElement>(null);
  const turn = Math.min(TURN_MS, ALL_TURNS_MS / periods.length);

  // The columns wait until someone has scrolled to them.
  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        setSeen(true);
        observer.disconnect();
      },
      { threshold: 0.4 },
    );
    observer.observe(plot.current!);
    return () => observer.disconnect();
  }, []);

  const ticks = axisTicks(Math.max(...periods.map((item) => item[measure])));
  const top = ticks.at(-1)!;
  const step =
    periods.length > LABEL_ALL ? Math.ceil(periods.length / LABELS) : 1;
  const active = pointed === null ? null : periods[pointed];

  const moveFocus = (event: React.KeyboardEvent) => {
    const last = periods.length - 1;
    const to = {
      ArrowLeft: Math.max(0, focused - 1),
      ArrowRight: Math.min(last, focused + 1),
      Home: 0,
      End: last,
    }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    setFocused(to);
    event.currentTarget
      .querySelectorAll<HTMLElement>('[data-column]')
      [to].focus();
  };

  return (
    <section className="grid grid-cols-[minmax(0,1fr)] gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold">{TITLES[unit]}</h2>
        <div role="group" aria-label="Show" className="flex gap-1">
          {MEASURES.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              aria-pressed={measure === value}
              onClick={() => setMeasure(value)}
              className="h-9 cursor-pointer rounded-lg px-3 text-sm font-semibold text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 aria-pressed:bg-secondary aria-pressed:text-foreground"
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3">
        <div
          aria-hidden
          className="relative h-64 w-12 text-right text-xs text-muted-foreground tabular-nums"
        >
          {ticks.map((tick) => (
            <span
              key={tick}
              className="absolute right-0 translate-y-1/2 leading-none"
              style={{ bottom: `${(tick / top) * 100}%` }}
            >
              {measure === 'ticketsSold'
                ? tick.toLocaleString('en')
                : formatShortMoney(tick, currency)}
            </span>
          ))}
        </div>
        <div ref={plot} className="relative h-64">
          {ticks.map((tick) => (
            <span
              key={tick}
              aria-hidden
              className="absolute inset-x-0 h-px bg-border"
              style={{ bottom: `${(tick / top) * 100}%` }}
            />
          ))}
          <div
            role="group"
            aria-label={`${TITLES[unit]}. Pick one to see its showings.`}
            className="absolute inset-0 flex"
            onKeyDown={moveFocus}
            onPointerLeave={() => setPointed(null)}
          >
            {periods.map((period, index) => {
              const isPicked = picked === period.startDate;
              return (
                <button
                  key={period.startDate}
                  type="button"
                  data-column
                  tabIndex={
                    index === Math.min(focused, periods.length - 1) ? 0 : -1
                  }
                  aria-pressed={isPicked}
                  aria-label={`${formatRange(period, today)}: ${formatMoney(period.income, currency)}, ${formatMoney(period.snacks, currency)} of it from snacks, ${ticketsText(period.ticketsSold)}`}
                  onPointerMove={() => setPointed(index)}
                  onFocus={() => {
                    setFocused(index);
                    setPointed(index);
                  }}
                  onBlur={() => setPointed(null)}
                  onClick={() => onPick(isPicked ? null : period)}
                  className="group/column relative h-full min-w-0 flex-1 cursor-pointer rounded-sm outline-none hover:bg-foreground/5 focus-visible:bg-foreground/10"
                >
                  <span
                    className={cn(
                      'column absolute inset-x-[max(1px,14%)] bottom-0 mx-auto max-w-6 rounded-t-sm transition-[height,background-color,opacity] duration-300',
                      isPicked
                        ? 'bg-tungsten'
                        : 'bg-velvet group-hover/column:brightness-125',
                      picked && !isPicked && 'opacity-45',
                    )}
                    style={{
                      height: `${(period[measure] / top) * 100}%`,
                      animationDelay: `${index * turn}ms`,
                      animationPlayState: isSeen ? 'running' : 'paused',
                    }}
                  />
                </button>
              );
            })}
          </div>
          {active && (
            <div
              aria-hidden
              className="pointer-events-none absolute z-10 grid w-max -translate-x-1/2 rounded-lg bg-popover px-3 py-2 text-sm shadow-lg"
              style={{
                left: `clamp(4.5rem, ${((pointed! + 0.5) / periods.length) * 100}%, 100% - 4.5rem)`,
                bottom: `min(${(active[measure] / top) * 100}% + 0.5rem, 100% - 4.75rem)`,
              }}
            >
              <span className="text-base font-semibold tabular-nums">
                {formatMoney(active.income, currency)}
              </span>
              <span className="tabular-nums">
                {formatMoney(active.snacks, currency)} from snacks
              </span>
              <span className="tabular-nums">
                {ticketsText(active.ticketsSold)}
              </span>
              <span className="text-muted-foreground">
                {formatRange(active, today)}
              </span>
            </div>
          )}
        </div>
        <div
          aria-hidden
          className="relative col-start-2 mt-2 h-9 text-center text-xs text-muted-foreground"
        >
          {periods.map(({ startDate }, index) => {
            const place = (index + 0.5) / periods.length;
            if (index % step || (step > 1 && place > LABEL_LIMIT)) return null;
            return (
              <span
                key={startDate}
                className="absolute -translate-x-1/2 whitespace-nowrap"
                style={{ left: `${place * 100}%` }}
              >
                {unit === 'day' && step === 1 ? (
                  <>
                    {formatDate(startDate, { weekday: 'short' })}
                    <br />
                    {Number(startDate.slice(-2))}
                  </>
                ) : (
                  formatDate(
                    startDate,
                    unit === 'month'
                      ? { month: 'short', year: '2-digit' }
                      : { day: 'numeric', month: 'short' },
                  )
                )}
              </span>
            );
          })}
        </div>
      </div>
    </section>
  );
}
