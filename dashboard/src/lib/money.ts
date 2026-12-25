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

/** For chart axes: 1250000000 kobo is "₦12.5M". */
export const formatShortMoney = (minor: number, currency: Currency): string =>
  new Intl.NumberFormat('en', {
    style: 'currency',
    currency,
    currencyDisplay: 'narrowSymbol',
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(minor / 100);

/** What someone typed as minor units, or null when it isn't a price. */
export const parsePrice = (text: string): number | null => {
  const plain = text.replaceAll(',', '').trim();
  if (!/^\d+(\.\d{1,2})?$/.test(plain)) return null;
  const minor = Math.round(Number(plain) * 100);
  return minor <= MAX_PRICE ? minor : null;
};

/** Round amounts someone is likely to hand over for a total, in minor units. */
export const likelyCash = (total: number): number[] => {
  if (total <= 0) return [];
  const unit = 10 ** Math.floor(Math.log10(total)) / 10;
  const amounts = [5, 10, 20, 50].map(
    (step) => Math.ceil(total / (step * unit)) * step * unit,
  );
  return [...new Set(amounts)]
    .filter((amount) => amount > total)
    .sort((a, b) => a - b)
    .slice(0, 3);
};
