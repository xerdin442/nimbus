import { ArrowDown, ArrowUp } from 'lucide-react';
import { Seat } from '@/components/shared/seat';
import { formatMoney } from '@/lib/money';
import { incomeOf, percentChange } from '@/lib/reports';
import type { ReportSummary } from '@/lib/types';

const SEATS = 10;
const count = (value: number) => value.toLocaleString('en');

function SeatRow({ taken }: { taken: boolean }) {
  return (
    <span className="flex gap-1">
      {Array.from({ length: SEATS }, (_, index) => (
        <Seat key={index} taken={taken} className="size-auto min-w-0 flex-1" />
      ))}
    </span>
  );
}

function Figure({
  label,
  value,
  children,
}: {
  label: string;
  value: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid content-start gap-1">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="grid gap-1">
        <span className="type-heading text-3xl">{value}</span>
        <span className="text-sm text-muted-foreground">{children}</span>
      </dd>
    </div>
  );
}

function Change({ percent, days }: { percent: number; days: number }) {
  const before = `the ${days === 1 ? 'day' : `${days} days`} before`;
  if (percent === 0) return <p>The same as {before}</p>;
  const Icon = percent > 0 ? ArrowUp : ArrowDown;
  return (
    <p className="flex items-center gap-1.5">
      <Icon aria-hidden className="size-4 shrink-0 text-tungsten" />
      <span>
        <strong className="font-semibold">
          {percent > 0 ? 'Up' : 'Down'} {count(Math.abs(percent))}%
        </strong>{' '}
        on {before}
      </span>
    </p>
  );
}

/** What was earned and how full the rooms were. The seats fill to the share that sold. */
export function Figures({
  totals,
  before,
  days,
}: {
  totals: ReportSummary['totals'];
  /** What the same number of days before earned, when it's known. */
  before?: number;
  days: number;
}) {
  const { currency, netRevenue, ticketsSold, concessions } = totals;
  const income = incomeOf(totals);
  const change = before === undefined ? null : percentChange(income, before);

  return (
    <dl className="grid gap-x-12 gap-y-9 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      <div className="grid content-start gap-2">
        <dt className="text-muted-foreground">Net income (excl. refunds)</dt>
        <dd className="grid gap-3">
          <span className="type-heading text-5xl wrap-anywhere sm:text-7xl">
            {formatMoney(income, currency)}
          </span>
          {change !== null && <Change percent={change} days={days} />}
        </dd>
      </div>
      <div className="grid content-start gap-2">
        <dt className="text-muted-foreground">How full the rooms were</dt>
        <dd className="grid gap-3">
          <span className="flex items-center gap-5">
            <span className="type-heading shrink-0 text-3xl">
              {Math.round(totals.occupancyPct)}%
            </span>
            <span aria-hidden className="relative max-w-96 flex-1">
              <SeatRow taken={false} />
              <span
                className="seats-fill absolute inset-0"
                style={{
                  clipPath: `inset(0 ${100 - totals.occupancyPct}% 0 0)`,
                }}
              >
                <SeatRow taken />
              </span>
            </span>
          </span>
          <span className="text-sm text-muted-foreground">
            {count(totals.seatsSold)} of {count(totals.capacity)} seats sold
          </span>
        </dd>
      </div>
      <div className="grid grid-cols-2 gap-x-8 gap-y-7 border-t border-input pt-6 lg:col-span-2 lg:grid-cols-4">
        <Figure label="Tickets" value={formatMoney(netRevenue, currency)}>
          From {count(ticketsSold)} sold, after refunds
        </Figure>
        <Figure
          label="Average ticket"
          value={
            ticketsSold
              ? formatMoney(
                  Math.round(netRevenue / ticketsSold / 100) * 100,
                  currency,
                )
              : 'None yet'
          }
        >
          After refunds
        </Figure>
        <Figure
          label="Snacks"
          value={formatMoney(concessions.netRevenue, currency)}
        >
          From {count(concessions.orders)}{' '}
          {concessions.orders === 1 ? 'order' : 'orders'}, after refunds
        </Figure>
        <Figure
          label="Refunded"
          value={formatMoney(totals.refunds + concessions.refunds, currency)}
        >
          Out of {formatMoney(totals.revenue + concessions.revenue, currency)}{' '}
          paid
        </Figure>
      </div>
    </dl>
  );
}
