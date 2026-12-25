/** 350000 kobo is "₦3,500"; cents only show when there are some. */
export const formatMoney = (minor: number, currency: string): string =>
  new Intl.NumberFormat('en', {
    style: 'currency',
    currency,
    currencyDisplay: 'narrowSymbol',
    trailingZeroDisplay: 'stripIfInteger',
  }).format(minor / 100);
