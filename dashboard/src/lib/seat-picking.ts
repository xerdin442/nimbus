import type { SeatType, ShowtimeSeats } from './types';

export type PickableSeat = ShowtimeSeats['seats'][number];

/** The most seats the API sells at once. */
export const MAX_SEATS = 10;

/** Rows this far back, as a share of the room, are the ones people ask for. */
const IDEAL_DEPTH = 0.65;
/** What leaving one seat on its own beside a group counts for, in seats of distance. */
const STRANDED_SEAT = 2;

export const seatName = ({
  rowLabel,
  number,
}: Pick<PickableSeat, 'rowLabel' | 'number'>): string => `${rowLabel}${number}`;

/** Free seats of one type side by side, with no aisle or taken seat between them. */
const runsOf = (seats: PickableSeat[]): PickableSeat[][] => {
  const runs: PickableSeat[][] = [];
  for (const seat of [...seats].sort(
    (a, b) => a.gridRow - b.gridRow || a.gridColumn - b.gridColumn,
  )) {
    if (!seat.available) continue;
    const run = runs.at(-1);
    const last = run?.at(-1);
    if (
      last?.gridRow === seat.gridRow &&
      last.gridColumn === seat.gridColumn - 1 &&
      last.type === seat.type
    ) {
      run!.push(seat);
    } else {
      runs.push([seat]);
    }
  }
  return runs;
};

/** Up to `count` seats together, from this one to the right, or further left where the row ends. */
export const seatsTogether = (
  seats: PickableSeat[],
  from: PickableSeat,
  count: number,
): PickableSeat[] => {
  if (!from.available) return [];
  // Wheelchair spaces go one at a time: whoever comes along usually wants an ordinary seat.
  if (from.type === 'wheelchair') return [from];
  const run = runsOf(
    seats.filter((seat) => seat.gridRow === from.gridRow),
  ).find((group) => group.some(({ id }) => id === from.id))!;
  const index = run.findIndex(({ id }) => id === from.id);
  const start = Math.max(0, Math.min(index, run.length - count));
  return run.slice(start, start + count);
};

/**
 * What tapping a seat does. A picked seat is let go. Any other fills the places left in the party,
 * and once everyone has a seat the whole party moves.
 */
export const pickSeat = (
  seats: PickableSeat[],
  picked: PickableSeat[],
  seat: PickableSeat,
  party: number,
): PickableSeat[] => {
  if (picked.some(({ id }) => id === seat.id)) {
    return picked.filter(({ id }) => id !== seat.id);
  }
  const kept = picked.length < party ? picked : [];
  const taken = new Set(kept.map(({ id }) => id));
  return [
    ...kept,
    ...seatsTogether(
      seats.filter(({ id }) => !taken.has(id)),
      seat,
      party - kept.length,
    ),
  ];
};

/** The best free seats of a type: together where there's room, or else as close as they come. */
export const bestSeats = (
  { rows, columns, seats }: ShowtimeSeats,
  type: SeatType,
  party: number,
): PickableSeat[] => {
  const picked: PickableSeat[] = [];
  let target = { row: (rows - 1) * IDEAL_DEPTH, column: (columns - 1) / 2 };

  while (picked.length < party) {
    const taken = new Set(picked.map(({ id }) => id));
    const runs = runsOf(
      seats.filter((seat) => seat.type === type && !taken.has(seat.id)),
    );
    const longest = Math.max(0, ...runs.map(({ length }) => length));
    const size = Math.min(party - picked.length, longest);
    if (!size) break;

    let best: { group: PickableSeat[]; score: number } | null = null;
    for (const run of runs) {
      for (let start = 0; start + size <= run.length; start++) {
        const after = run.length - start - size;
        const score =
          Math.abs(run[start].gridRow - target.row) +
          Math.abs(run[start].gridColumn + (size - 1) / 2 - target.column) +
          (start === 1 || after === 1 ? STRANDED_SEAT : 0);
        if (!best || score < best.score) {
          best = { group: run.slice(start, start + size), score };
        }
      }
    }
    picked.push(...best!.group);
    target = {
      row: picked[0].gridRow,
      column:
        picked.reduce((sum, { gridColumn }) => sum + gridColumn, 0) /
        picked.length,
    };
  }
  return picked;
};
