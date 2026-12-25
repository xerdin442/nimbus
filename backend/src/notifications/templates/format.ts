import { DAY_MS } from '@src/common/util';

export const formatMoney = (amount: number, currency: string): string =>
  new Intl.NumberFormat('en', {
    style: 'currency',
    currency,
    currencyDisplay: 'narrowSymbol',
    trailingZeroDisplay: 'stripIfInteger',
  }).format(amount / 100);

export const formatNumber = (value: number): string =>
  new Intl.NumberFormat('en').format(value);

/** "2 January 2027" */
export const formatDay = (date: Date, timeZone = 'UTC'): string =>
  new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone }).format(
    date,
  );

/** "Sat, 2 January 2027 at 7:30 pm" */
export const formatShowtime = (startsAt: Date, timeZone: string): string => {
  const weekday = new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    timeZone,
  }).format(startsAt);
  const time = new Intl.DateTimeFormat('en-GB', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone,
  }).format(startsAt);
  return `${weekday}, ${formatDay(startsAt, timeZone)} at ${time}`;
};

/** Whole days from now, counting a part of a day as one. */
export const daysUntil = (date: Date): number =>
  Math.max(0, Math.ceil((date.getTime() - Date.now()) / DAY_MS));
