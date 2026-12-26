import type { InventorySeat } from '@src/common/types';

type Seat = Pick<InventorySeat, 'id' | 'gridRow' | 'gridColumn' | 'type'>;

const partySize = ({ type }: Seat): number => {
  if (type === 'couple') return 2;
  if (type === 'wheelchair') return 1;
  return 1 + Math.floor(Math.random() * 4);
};

/** Groups sitting side by side in the same kind of seat, until about `share` of the room is sold. */
export const pickParties = (seats: Seat[], share: number): string[][] => {
  const parties: Seat[][] = [];
  let left = 0;

  for (const seat of seats) {
    const party = parties.at(-1);
    const last = party?.at(-1);
    const isBeside =
      last?.gridRow === seat.gridRow &&
      last.gridColumn === seat.gridColumn - 1 &&
      last.type === seat.type;

    if (party && isBeside && left > 0) {
      party.push(seat);
      left -= 1;
    } else {
      parties.push([seat]);
      left = partySize(seat) - 1;
    }
  }

  const picked: string[][] = [];
  const target = Math.round(seats.length * share);
  let sold = 0;
  while (sold < target && parties.length) {
    const [party] = parties.splice(
      Math.floor(Math.random() * parties.length),
      1,
    );
    picked.push(party.map(({ id }) => id));
    sold += party.length;
  }
  return picked;
};
