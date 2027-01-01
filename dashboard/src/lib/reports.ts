import { addDays, formatDate, weekOf } from './schedule';
import type { DateRange, ReportDay } from './types';

const DAY_MS = 24 * 60 * 60_000;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
/** Longer ranges are drawn by the week, then by the month. */
const MAX_DAYS = 92;
const MAX_WEEKS_IN_DAYS = 400;
const AXIS_STEPS = 5;

/** Ranges counted back from today. */
export const RECENT_DAYS = [7, 30, 90] as const;
const DEFAULT_DAYS = 30;

export const daysIn = ({ startDate, endDate }: DateRange): number =>
  (Date.parse(endDate) - Date.parse(startDate)) / DAY_MS + 1;

export const recentRange = (days: number, today: string): DateRange => ({
  startDate: addDays(today, 1 - days),
  endDate: today,
});

const isDate = (text: string | null): text is string =>
  text !== null && DATE.test(text) && !Number.isNaN(Date.parse(text));

/** What the address asks for: two dates, or a number of days up to today (30 when it says nothing). */
export const rangeFrom = (
  params: URLSearchParams,
  today: string,
): DateRange & { days: number | null } => {
  const startDate = params.get('from');
  const endDate = params.get('to');
  if (isDate(startDate) && isDate(endDate) && startDate <= endDate) {
    return { startDate, endDate, days: null };
  }
  const asked = Number(params.get('days'));
  const days = RECENT_DAYS.find((count) => count === asked) ?? DEFAULT_DAYS;
  return { ...recentRange(days, today), days };
};

/** Tickets and snacks together, after refunds. */
export const incomeOf = ({
  netRevenue,
  concessions,
}: Pick<ReportDay, 'netRevenue' | 'concessions'>): number =>
  netRevenue + concessions.netRevenue;

/** The same number of days, just before. */
export const rangeBefore = (range: DateRange): DateRange => ({
  startDate: addDays(range.startDate, -daysIn(range)),
  endDate: addDays(range.startDate, -1),
});

/** Whole percent, or null when there was nothing before to compare with. */
export const percentChange = (now: number, before: number): number | null =>
  before > 0 ? Math.round((now / before - 1) * 100) : null;

export type Unit = 'day' | 'week' | 'month';

export interface Period extends DateRange {
  income: number;
  /** The snacks' part of it. */
  snacks: number;
  ticketsSold: number;
}

const endOf = (unit: Unit, date: string): string => {
  if (unit === 'day') return date;
  if (unit === 'week') return weekOf(date)[6];
  const [year, month] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
};

/** One column of the chart each, with the quiet days the API leaves out. */
export const periodsIn = (
  range: DateRange,
  byDay: ReportDay[],
): { unit: Unit; periods: Period[] } => {
  const length = daysIn(range);
  const unit =
    length <= MAX_DAYS ? 'day' : length <= MAX_WEEKS_IN_DAYS ? 'week' : 'month';
  const periods: Period[] = [];
  let next = 0;
  for (
    let startDate = range.startDate;
    startDate <= range.endDate;
    startDate = addDays(periods.at(-1)!.endDate, 1)
  ) {
    const last = endOf(unit, startDate);
    const period = {
      startDate,
      endDate: last < range.endDate ? last : range.endDate,
      income: 0,
      snacks: 0,
      ticketsSold: 0,
    };
    for (; byDay[next]?.date <= period.endDate; next += 1) {
      period.income += incomeOf(byDay[next]);
      period.snacks += byDay[next].concessions.netRevenue;
      period.ticketsSold += byDay[next].ticketsSold;
    }
    periods.push(period);
  }
  return { unit, periods };
};

/** Round numbers from zero to just past the highest value. */
export const axisTicks = (highest: number): number[] => {
  const rough = Math.max(highest, 1) / AXIS_STEPS;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = Math.max(
    1,
    [1, 2, 2.5, 5, 10].map((n) => n * power).find((n) => n >= rough)!,
  );
  return Array.from(
    { length: Math.max(1, Math.ceil(highest / step)) + 1 },
    (_, index) => index * step,
  );
};

/** "Fri 25 Dec", or "14 to 20 Dec" for longer. The year shows when it isn't this one. */
export const formatRange = (
  { startDate, endDate }: DateRange,
  today: string,
): string => {
  const year = endDate.slice(0, 4) === today.slice(0, 4) ? '' : 'numeric';
  const withYear = year ? ({ year } as const) : {};
  if (startDate === endDate) {
    return formatDate(startDate, {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      ...withYear,
    });
  }
  const sameYear = startDate.slice(0, 4) === endDate.slice(0, 4);
  const sameMonth = startDate.slice(0, 7) === endDate.slice(0, 7);
  const first = formatDate(startDate, {
    day: 'numeric',
    ...(sameMonth ? {} : { month: 'short' }),
    ...(sameYear ? {} : { year: 'numeric' }),
  });
  return `${first} to ${formatDate(endDate, { day: 'numeric', month: 'short', ...(sameYear ? withYear : { year: 'numeric' }) })}`;
};
