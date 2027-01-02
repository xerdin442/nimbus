import { formatMoney } from '@/lib/money';
import type { Currency, SoldConcession } from '@/lib/types';

/** What was sold, a line each, at the price it had then. */
export function SoldItems({
  items,
  currency,
}: {
  items: SoldConcession[];
  currency: Currency;
}) {
  return (
    <ul className="grid gap-2">
      {items.map(({ itemId, name, price, quantity }, index) => (
        <li
          key={itemId ?? `${name} ${index}`}
          className="flex items-baseline justify-between gap-6"
        >
          <span className="min-w-0 wrap-anywhere">
            <span className="font-semibold tabular-nums">{quantity}</span> ×{' '}
            {name}
          </span>
          <span className="shrink-0 tabular-nums">
            {formatMoney(price * quantity, currency)}
          </span>
        </li>
      ))}
    </ul>
  );
}
