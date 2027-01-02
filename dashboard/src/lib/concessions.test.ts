import { describe, expect, it } from 'vitest';
import {
  mostOf,
  parseStock,
  snacksIn,
  snacksText,
  toOrder,
} from './concessions';
import type { ConcessionItem } from './types';

const item = (
  id: string,
  price: number,
  stockCount: number | null,
): ConcessionItem => ({
  id,
  locationId: 'here',
  name: id,
  description: null,
  category: 'snacks',
  price,
  currency: 'NGN',
  imageUrl: null,
  stockCount,
  isSoldOut: false,
  available: stockCount !== 0,
});

it('reads stock counts, and only whole ones', () => {
  expect(parseStock(' 1,200 ')).toBe(1200);
  expect(parseStock('0')).toBe(0);
  for (const text of ['', '-1', '2.5', 'ten', '1000001']) {
    expect(parseStock(text)).toBeNull();
  }
});

it('sells up to what’s left, or 20 of something nobody counts', () => {
  expect(mostOf(item('zobo', 1, 3))).toBe(3);
  expect(mostOf(item('zobo', 1, 500))).toBe(20);
  expect(mostOf(item('popcorn', 1, null))).toBe(20);
  expect(mostOf({ ...item('popcorn', 1, null), available: false })).toBe(0);
});

describe('snacksIn', () => {
  const menu = [item('popcorn', 200, null), item('hot dog', 250, 2)];

  it('adds up what was picked', () => {
    const snacks = snacksIn(menu, { 'hot dog': 2, popcorn: 1 });
    expect(snacks.total).toBe(700);
    expect(snacks.short).toEqual([]);
    expect(toOrder(snacks)).toEqual([
      { itemId: 'popcorn', quantity: 1 },
      { itemId: 'hot dog', quantity: 2 },
    ]);
  });

  it('says what ran out, and never charges for it', () => {
    const some = snacksIn(menu, { 'hot dog': 5 });
    expect(some).toMatchObject({ total: 500, short: [{ id: 'hot dog' }] });
    const none = snacksIn([item('hot dog', 250, 0)], { 'hot dog': 1 });
    expect(none).toMatchObject({ lines: [], total: 0, short: [{}] });
    expect(snacksIn(undefined, { popcorn: 1 }).total).toBe(0);
  });
});

it('writes an order as one line', () => {
  const sold = { itemId: null, price: 1 };
  expect(
    snacksText([
      { ...sold, name: 'Large popcorn', quantity: 2 },
      { ...sold, name: 'Zobo', quantity: 1 },
    ]),
  ).toBe('2 × Large popcorn, Zobo');
});
