import type { ShowtimeView, Timings } from './types';

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const ROUND_TO_MS = 5 * MINUTE_MS;
/** Hours after midnight the board always covers. */
const OPENS_AT = 9;
const CLOSES_AT = 24;

type Times = Pick<ShowtimeView, 'startsAt' | 'cleanupEndsAt'>;

/** The calendar day (YYYY-MM-DD) it is somewhere. */
export const localDate = (timeZone: string, at: Date): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone }).format(at);

export const addDays = (date: string, days: number): string => {
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() + days);
  return day.toISOString().slice(0, 10);
};

/** Monday to Sunday. */
export const weekOf = (date: string): string[] => {
  const weekday = (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7;
  return Array.from({ length: 7 }, (_, day) => addDays(date, day - weekday));
};

export const formatDate = (
  date: string,
  options: Intl.DateTimeFormatOptions,
): string =>
  new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' }).format(
    new Date(`${date}T00:00:00Z`),
  );

/** "Thu 24 Dec, 19:30" where the cinema is. */
export const formatMoment = (timeZone: string, at: string): string =>
  new Intl.DateTimeFormat('en-GB', {
    timeZone,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(at));

/** How far a zone's clocks are ahead of UTC at a moment. */
const offsetAt = (timeZone: string, at: number): number => {
  const clock = new Intl.DateTimeFormat('sv-SE', {
    timeZone,
    dateStyle: 'short',
    timeStyle: 'medium',
  }).format(at);
  return Date.parse(`${clock.replace(' ', 'T')}Z`) - at;
};

/** The moment a zone's clocks show this date and time (HH:MM). */
export const zonedTime = (
  timeZone: string,
  date: string,
  time: string,
): Date => {
  const clock = Date.parse(`${date}T${time}:00Z`);
  // The second pass settles days when the clocks change.
  const guess = clock - offsetAt(timeZone, clock);
  return new Date(clock - offsetAt(timeZone, guess));
};

/** When a showing ends and when its screen is free again, worked out as the API does. */
export const scheduleFor = (
  startsAt: Date,
  runtimeMinutes: number,
  { adsMinutes, cleanupMinutes }: Timings,
) => {
  const endsAt = startsAt.getTime() + (adsMinutes + runtimeMinutes) * MINUTE_MS;
  return {
    startsAt: startsAt.toISOString(),
    endsAt: new Date(endsAt).toISOString(),
    cleanupEndsAt: new Date(endsAt + cleanupMinutes * MINUTE_MS).toISOString(),
  };
};

/** The first showing that needs the screen at the same time. Back to back is fine. */
export const findClash = <T extends Times>(
  { startsAt, cleanupEndsAt }: Times,
  others: T[],
): T | undefined =>
  others.find(
    (other) =>
      Date.parse(startsAt) < Date.parse(other.cleanupEndsAt) &&
      Date.parse(other.startsAt) < Date.parse(cleanupEndsAt),
  );

/** The soonest start, no earlier than asked, when the screen stays free long enough. */
export const nextFreeStart = (wanted: Times, others: Times[]): Date => {
  const length = Date.parse(wanted.cleanupEndsAt) - Date.parse(wanted.startsAt);
  let start = Date.parse(wanted.startsAt);
  for (;;) {
    const clash = findClash(
      {
        startsAt: new Date(start).toISOString(),
        cleanupEndsAt: new Date(start + length).toISOString(),
      },
      others,
    );
    if (!clash) return new Date(start);
    start =
      Math.ceil(Date.parse(clash.cleanupEndsAt) / ROUND_TO_MS) * ROUND_TO_MS;
  }
};

/** The hours a day's board covers: the usual ones, stretched to fit early and late showings. */
export const boardFor = (timeZone: string, date: string, showings: Times[]) => {
  const midnight = zonedTime(timeZone, date, '00:00').getTime();
  const hour = (at: string) => (Date.parse(at) - midnight) / HOUR_MS;
  const from = Math.max(
    0,
    Math.min(OPENS_AT, ...showings.map((s) => Math.floor(hour(s.startsAt)))),
  );
  const to = Math.max(
    CLOSES_AT,
    ...showings.map((s) => Math.ceil(hour(s.cleanupEndsAt))),
  );
  return {
    hours: Array.from(
      { length: to - from },
      (_, index) => new Date(midnight + (from + index) * HOUR_MS),
    ),
    /** Where a moment falls, as a percentage of the board's width. */
    position: (at: string | number) =>
      (((typeof at === 'number' ? at : Date.parse(at)) - midnight) / HOUR_MS -
        from) *
      (100 / (to - from)),
  };
};

/** "16 December 2026" by the reader's own calendar. */
export const formatDay = (at: string): string =>
  new Intl.DateTimeFormat('en-GB', { dateStyle: 'long' }).format(new Date(at));
