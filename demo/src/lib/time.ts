export const SECOND_MS = 1000;
export const MINUTE_MS = 60 * SECOND_MS;
export const DAY_MS = 24 * 60 * MINUTE_MS;

/** How many days ahead people can browse. */
const DAYS_SHOWN = 7;

/** The local date where the cinema is, as YYYY-MM-DD. */
export const localDate = (at: Date | string, timeZone: string): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone, dateStyle: 'short' }).format(
    new Date(at),
  );

/** Today and the days after it, where the cinema is. */
export const upcomingDates = (timeZone: string, now = new Date()): string[] => {
  const today = Date.parse(localDate(now, timeZone));
  return Array.from({ length: DAYS_SHOWN }, (_, day) =>
    new Date(today + day * DAY_MS).toISOString().slice(0, 10),
  );
};

/** Part of a YYYY-MM-DD date, such as its weekday. */
export const formatDate = (
  date: string,
  options: Intl.DateTimeFormatOptions,
): string =>
  new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...options }).format(
    new Date(date),
  );

/** "7:30 pm" where the cinema is, kept on one line. */
export const formatTime = (at: string, timeZone: string): string =>
  new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  })
    .format(new Date(at))
    .replace(/\s/g, '\u00a0');

/** "Sun 27 Dec, 7:30 pm" where the cinema is. */
export const formatStart = (at: string, timeZone: string): string =>
  `${formatDate(localDate(at, timeZone), {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).replace(',', '')}, ${formatTime(at, timeZone)}`;

/** 151 minutes is "2h 31m". */
export const formatRuntime = (minutes: number): string =>
  [Math.floor(minutes / 60), minutes % 60]
    .map((value, i) => (value ? `${value}${'hm'[i]}` : ''))
    .filter(Boolean)
    .join(' ');

/** What's left as "9:05", and never below zero. */
export const formatCountdown = (ms: number): string => {
  const seconds = Math.max(0, Math.ceil(ms / SECOND_MS));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
};
