import { mostOf, type Snacks } from '@/lib/concessions';
import { formatMoney } from '@/lib/money';
import type { Currency } from '@/lib/types';

/** The snacks on the till, and a warning when there are fewer left than were picked. */
export function SnackLines({
  snacks: { lines, short },
  currency,
}: {
  snacks: Snacks;
  currency: Currency;
}) {
  if (!lines.length && !short.length) return null;

  return (
    <div className="grid gap-2 border-t pt-4">
      <h3 className="font-semibold">Snacks</h3>
      <ul className="grid gap-1.5">
        {lines.map(({ item, quantity }) => (
          <li key={item.id} className="flex justify-between gap-4">
            <span className="min-w-0 wrap-anywhere">
              <span
                key={quantity}
                className="pop inline-block font-semibold tabular-nums"
              >
                {quantity}
              </span>{' '}
              × {item.name}
            </span>
            <span className="shrink-0 tabular-nums">
              {formatMoney(item.price * quantity, currency)}
            </span>
          </li>
        ))}
      </ul>
      {short.map((item) => (
        <p key={item.id} role="alert" className="text-sm text-destructive">
          {mostOf(item)
            ? `There are only ${mostOf(item)} of ${item.name} left.`
            : `${item.name} has just sold out.`}
        </p>
      ))}
    </div>
  );
}
