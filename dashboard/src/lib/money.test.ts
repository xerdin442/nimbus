import { describe, expect, it } from 'vitest';
import { likelyCash } from './money';

describe('likelyCash', () => {
  it('offers the round amounts above a total', () => {
    expect(likelyCash(1_350_000)).toEqual([1_500_000, 2_000_000, 5_000_000]);
    expect(likelyCash(450_000)).toEqual([500_000, 600_000]);
    expect(likelyCash(0)).toEqual([]);
  });
});
