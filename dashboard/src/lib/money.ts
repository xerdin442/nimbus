import type { Currency } from './types';

/** The API's highest price for one seat, in minor units. */
const MAX_PRICE = 1_000_000_000;

/** 350000 kobo is "₦3,500"; cents only show when there are some. */
export const formatMoney = (minor: number, currency: Currency): string =>
  new Intl.NumberFormat('en', {
    style: 'currency',
    currency,
    currencyDisplay: 'narrowSymbol',
    trailingZeroDisplay: 'stripIfInteger',
  }).format(minor / 100);

/** What someone typed as minor units, or null when it isn't a price. */
export const parsePrice = (text: string): number | null => {
  const plain = text.replaceAll(',', '').trim();
  if (!/^\d+(\.\d{1,2})?$/.test(plain)) return null;
  const minor = Math.round(Number(plain) * 100);
  return minor <= MAX_PRICE ? minor : null;
};
