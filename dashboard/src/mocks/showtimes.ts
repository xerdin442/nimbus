import { hash } from '@/lib/movies';
import {
  addDays,
  findClash,
  localDate,
  scheduleFor,
  zonedTime,
} from '@/lib/schedule';
import type { Mode, SeatLayout, SeatPrices, Showtime } from '@/lib/types';
import type { MockData } from './data';

export type MockShowtime = Showtime & {
  organizationId: string;
  mode: Mode;
  layoutId: string;
  /** How full the sample reservations make it, and when they were made up. */
  booked: { share: number; at: string } | null;
  cancelledAt: string | null;
};

export const SETTINGS = { adsMinutes: 15, cleanupMinutes: 15 };

const DAYS_AHEAD = 6;
/** Live sales go back as far as the plan keeps reports. */
export const HISTORY_DAYS = 90;
/** The live history is long, so lists across every showing only look back this far. */
const RECENT_MS = 7 * 24 * 60 * 60_000;
/** Showings this far ahead are still being planned. */
const DRAFTS_FROM = 5;
const CANCELLED_BEFORE_MS = 3 * 60 * 60_000;
const PRICES: Required<SeatPrices> = {
  standard: 450_000,
  vip: 800_000,
  couple: 1_200_000,
  wheelchair: 450_000,
};

/** Start times and the film (by position in the sample list) for each screen. */
type Programme = Record<string, [time: string, film: number][]>;

const TEST_PROGRAMME: Programme = {
  'scr-lekki-1': [
    ['10:00', 10],
    ['13:10', 9],
    ['16:20', 4],
    ['19:30', 9],
  ],
  'scr-lekki-2': [
    ['11:00', 6],
    ['13:45', 7],
    ['17:00', 3],
    ['20:15', 5],
  ],
  'scr-lekki-3': [
    ['15:30', 8],
    ['18:30', 2],
    ['21:30', 8],
  ],
  'scr-surulere-1': [
    ['12:00', 7],
    ['15:00', 10],
    ['18:15', 5],
  ],
};
const LIVE_PROGRAMME: Programme = {
  'scr-lekki-1': [
    ['10:00', 4],
    ['13:10', 3],
    ['16:20', 1],
    ['19:30', 3],
  ],
  'scr-lekki-2': [
    ['11:00', 1],
    ['13:45', 2],
    ['17:00', 4],
    ['20:15', 2],
  ],
  'scr-lekki-3': [
    ['15:30', 2],
    ['18:30', 3],
    ['21:30', 2],
  ],
  'scr-surulere-1': [
    ['12:00', 1],
    ['15:00', 4],
    ['18:15', 3],
  ],
};

/** How full live showings get, by weekday (Sunday first) and by film. */
const WEEKDAY_PULL = [0.85, 0.45, 0.6, 0.5, 0.6, 0.9, 1];
const FILM_PULL = [0.7, 0.55, 0.95, 0.85];

const liveShare = (id: string, date: string, time: string, film: number) => {
  const hour = Number(time.slice(0, 2));
  const timePull = hour < 13 ? 0.5 : hour < 18 ? 0.8 : 1;
  const luck = 0.8 + (hash(id) % 40) / 100;
  return (
    WEEKDAY_PULL[new Date(date).getUTCDay()] *
    FILM_PULL[film - 1] *
    timePull *
    luck
  );
};

export const seatKey = ({
  gridRow,
  gridColumn,
}: Pick<SeatLayout['seats'][number], 'gridRow' | 'gridColumn'>) =>
  `${gridRow}:${gridColumn}`;

export const pricesFor = (
  { seats }: SeatLayout,
  prices: SeatPrices,
): SeatPrices =>
  Object.fromEntries(
    [...new Set(seats.map(({ type }) => type))].map((type) => [
      type,
      prices[type],
    ]),
  );

export const recentShowtimes = ({ showtimes }: MockData): MockShowtime[] =>
  showtimes.filter(
    ({ startsAt }) => Date.parse(startsAt) > Date.now() - RECENT_MS,
  );

const fillIn = (
  data: MockData,
  at: Date,
  mode: Mode,
  programme: Programme,
  range: { from: number; to: number },
) => {
  const today = localDate('Africa/Lagos', at);
  const until = addDays(today, range.to);
  const earliest = addDays(today, range.from);
  const filled = data.programmedUntil[mode];
  let date = filled ? addDays(filled, 1) : earliest;
  if (date < earliest) date = earliest;
  const isTest = mode === 'test';

  for (; date <= until; date = addDays(date, 1)) {
    for (const [screenId, showings] of Object.entries(programme)) {
      const screen = data.screens.find((item) => item.id === screenId)!;
      const layout = data.layouts[screenId];
      if (screen.archivedAt) continue;

      for (const [time, film] of showings) {
        const movie = data.movies.find(
          ({ id }) => id === `mov-${mode}-${film}`,
        )!;
        const times = scheduleFor(
          zonedTime('Africa/Lagos', date, time),
          movie.runtimeMinutes,
          SETTINGS,
        );
        const busy = data.showtimes.filter(
          (item) =>
            item.screenId === screenId &&
            item.mode === mode &&
            item.status !== 'cancelled',
        );
        if (movie.archivedAt || findClash(times, busy)) continue;

        const id = `show-${isTest ? '' : 'live-'}${date}-${screenId}-${time.replace(':', '')}`;
        const daysAhead =
          (Date.parse(date) - Date.parse(today)) / (24 * 60 * 60_000);
        const isDraft = daysAhead >= DRAFTS_FROM;
        const isCancelled = isTest
          ? daysAhead === 0 && screenId === 'scr-lekki-2' && time === '11:00'
          : hash(`cancelled ${id}`) % 60 === 0;
        const share = isTest
          ? (0.35 + (hash(id) % 60) / 100) / (Math.max(0, daysAhead) + 1)
          : liveShare(id, date, time, film);
        data.showtimes.push({
          id,
          organizationId: screen.organizationId,
          mode,
          locationId: screen.locationId,
          screenId,
          movieId: movie.id,
          layoutId: layout.id,
          ...times,
          prices: pricesFor(layout, PRICES),
          status: isDraft ? 'draft' : isCancelled ? 'cancelled' : 'published',
          booked: isDraft ? null : { share, at: at.toISOString() },
          cancelledAt: isCancelled
            ? new Date(
                Math.min(
                  at.getTime(),
                  Date.parse(times.startsAt) - CANCELLED_BEFORE_MS,
                ),
              ).toISOString()
            : null,
        });
      }
    }
  }
  data.programmedUntil[mode] = until;
};

/**
 * Fills in the sample cinema's programme: in test mode from yesterday to a week ahead, in live mode
 * the months behind today, for the reports. Runs whenever the demo is opened, so there is always
 * something on today, and leaves people's own showtimes alone.
 */
export const extendProgramme = (data: MockData, at = new Date()) => {
  fillIn(data, at, 'test', TEST_PROGRAMME, { from: -1, to: DAYS_AHEAD });
  fillIn(data, at, 'live', LIVE_PROGRAMME, { from: -HISTORY_DAYS, to: 0 });
};
