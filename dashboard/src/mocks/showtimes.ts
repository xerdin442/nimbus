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
const PROGRAMME: Record<string, [time: string, film: number][]> = {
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

/**
 * Fills in the sample cinema's test programme from yesterday to a week ahead. Runs whenever the
 * demo is opened, so there is always something on today, and leaves people's own showtimes alone.
 */
export const extendProgramme = (data: MockData, at = new Date()) => {
  const today = localDate('Africa/Lagos', at);
  const until = addDays(today, DAYS_AHEAD);
  const yesterday = addDays(today, -1);
  let date = data.programmedUntil
    ? addDays(data.programmedUntil, 1)
    : yesterday;
  if (date < yesterday) date = yesterday;

  for (; date <= until; date = addDays(date, 1)) {
    for (const [screenId, showings] of Object.entries(PROGRAMME)) {
      const screen = data.screens.find((item) => item.id === screenId)!;
      const layout = data.layouts[screenId];
      if (screen.archivedAt) continue;

      for (const [time, film] of showings) {
        const movie = data.movies.find(({ id }) => id === `mov-test-${film}`)!;
        const times = scheduleFor(
          zonedTime('Africa/Lagos', date, time),
          movie.runtimeMinutes,
          SETTINGS,
        );
        const busy = data.showtimes.filter(
          (item) =>
            item.screenId === screenId &&
            item.mode === 'test' &&
            item.status !== 'cancelled',
        );
        if (movie.archivedAt || findClash(times, busy)) continue;

        const id = `show-${date}-${screenId}-${time.replace(':', '')}`;
        const daysAhead =
          (Date.parse(date) - Date.parse(today)) / (24 * 60 * 60_000);
        const isDraft = daysAhead >= DRAFTS_FROM;
        const isCancelled =
          daysAhead === 0 && screenId === 'scr-lekki-2' && time === '11:00';
        const popularity = 0.35 + (hash(id) % 60) / 100;
        data.showtimes.push({
          id,
          organizationId: screen.organizationId,
          mode: 'test',
          locationId: screen.locationId,
          screenId,
          movieId: movie.id,
          layoutId: layout.id,
          ...times,
          prices: pricesFor(layout, PRICES),
          status: isDraft ? 'draft' : isCancelled ? 'cancelled' : 'published',
          booked: isDraft
            ? null
            : {
                share: popularity / (Math.max(0, daysAhead) + 1),
                at: at.toISOString(),
              },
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
  data.programmedUntil = until;
};
