import type { Seat } from './types';

/** The most seats the API sells at once. */
export const MAX_SEATS = 10;

export const seatName = ({
  rowLabel,
  number,
}: Pick<Seat, 'rowLabel' | 'number'>): string => `${rowLabel}${number}`;

/** Up to `count` free seats of one type side by side, from this one to the right, or further left where they end. */
export const seatsTogether = (
  seats: Seat[],
  from: Seat,
  count: number,
): Seat[] => {
  // Wheelchair spaces go one at a time: whoever comes along usually wants an ordinary seat.
  if (from.type === 'wheelchair') return [from];
  const free = new Map(
    seats
      .filter(
        ({ gridRow, type, available }) =>
          available && gridRow === from.gridRow && type === from.type,
      )
      .map((seat) => [seat.gridColumn, seat]),
  );
  const group = [from];
  for (const step of [1, -1]) {
    let next = free.get(from.gridColumn + step);
    while (next && group.length < count) {
      group.push(next);
      next = free.get(next.gridColumn + step);
    }
  }
  return group.sort((a, b) => a.gridColumn - b.gridColumn);
};

/**
 * What tapping a seat does. A picked seat is let go. Any other fills the places left in the party,
 * and once everyone has a seat the whole party moves.
 */
export const pickSeat = (
  seats: Seat[],
  picked: Seat[],
  seat: Seat,
  party: number,
): Seat[] => {
  if (!seat.available) return picked;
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
