import type {
  ConcessionCategory,
  ConcessionItem,
  SoldConcession,
} from './types';

export const CATEGORY_NAMES: Record<ConcessionCategory, string> = {
  popcorn: 'Popcorn',
  drinks: 'Drinks',
  snacks: 'Snacks',
  combos: 'Combos',
};

/** The API's most of one thing in an order. */
const MAX_QUANTITY = 20;
const MAX_STOCK = 1_000_000;
const RUNNING_LOW = 5;

/** What someone typed as a stock count, or null when it isn't one. */
export const parseStock = (text: string): number | null => {
  const plain = text.replaceAll(',', '').trim();
  if (!/^\d+$/.test(plain)) return null;
  const count = Number(plain);
  return count <= MAX_STOCK ? count : null;
};

/** How many of it one order can have right now. */
export const mostOf = ({
  available,
  stockCount,
}: Pick<ConcessionItem, 'available' | 'stockCount'>): number =>
  available ? Math.min(stockCount ?? MAX_QUANTITY, MAX_QUANTITY) : 0;

export const isLow = ({
  available,
  stockCount,
}: Pick<ConcessionItem, 'available' | 'stockCount'>): boolean =>
  available && stockCount !== null && stockCount <= RUNNING_LOW;

/** How many of each item someone asked for, by its id. */
export type Basket = Record<string, number>;

export interface Snacks {
  lines: { item: ConcessionItem; quantity: number }[];
  total: number;
  /** Asked for, then sold somewhere else before it was paid for. */
  short: ConcessionItem[];
}

/** What can be sold of a basket as the menu stands now, in the menu's order. */
export const snacksIn = (
  menu: ConcessionItem[] | undefined,
  basket: Basket,
): Snacks => {
  const asked = (menu ?? []).filter(({ id }) => basket[id]);
  const lines = asked
    .map((item) => ({
      item,
      quantity: Math.min(basket[item.id], mostOf(item)),
    }))
    .filter(({ quantity }) => quantity > 0);
  return {
    lines,
    total: lines.reduce(
      (sum, { item, quantity }) => sum + item.price * quantity,
      0,
    ),
    short: asked.filter((item) => basket[item.id] > mostOf(item)),
  };
};

export const toOrder = ({ lines }: Snacks) =>
  lines.map(({ item, quantity }) => ({ itemId: item.id, quantity }));

/** "2 × Large popcorn, Zobo" */
export const snacksText = (items: SoldConcession[]): string =>
  items
    .map(({ name, quantity }) =>
      quantity === 1 ? name : `${quantity} × ${name}`,
    )
    .join(', ');
