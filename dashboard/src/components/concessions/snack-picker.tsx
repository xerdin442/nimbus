'use client';

import { Minus } from 'lucide-react';
import { IconButton } from '@/components/shared/icon-button';
import { type Basket, isLow, mostOf } from '@/lib/concessions';
import { formatMoney } from '@/lib/money';
import type { ConcessionItem } from '@/lib/types';
import { cn } from '@/lib/utils';
import { SnackPicture } from './snack-picture';

/** The menu as buttons: each tap adds one. */
export function SnackPicker({
  menu,
  basket,
  onChange,
}: {
  menu: ConcessionItem[];
  basket: Basket;
  onChange: (basket: Basket) => void;
}) {
  return (
    <ul className="grid gap-2.5 sm:grid-cols-[repeat(auto-fill,minmax(16rem,1fr))]">
      {menu.map((item, turn) => {
        const { id, name, price, currency, category, imageUrl, available } =
          item;
        const most = mostOf(item);
        const quantity = Math.min(basket[id] ?? 0, most);
        const set = (next: number) => onChange({ ...basket, [id]: next });
        return (
          <li
            key={id}
            className={cn(
              'served flex items-center rounded-xl bg-card ring-2 ring-transparent transition-shadow',
              quantity > 0 && 'ring-foreground',
            )}
            style={{ '--turn': turn } as React.CSSProperties}
          >
            <button
              type="button"
              disabled={quantity >= most}
              aria-label={`Add ${name}, ${formatMoney(price, currency)}`}
              onClick={() => set(quantity + 1)}
              className="group flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-xl p-2.5 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed"
            >
              <SnackPicture
                category={category}
                url={imageUrl}
                className={cn(
                  'size-14 transition-transform duration-200 group-enabled:group-hover:-rotate-3',
                  !available && 'opacity-60 grayscale',
                )}
              />
              <span className="min-w-0 flex-1">
                <span
                  className={cn(
                    'block font-semibold wrap-anywhere',
                    !available && 'text-muted-foreground',
                  )}
                >
                  {name}
                </span>
                <span className="flex flex-wrap gap-x-2 text-sm text-muted-foreground tabular-nums">
                  {available ? formatMoney(price, currency) : 'Sold out'}
                  {isLow(item) && (
                    <span className="font-semibold text-destructive">
                      {item.stockCount} left
                    </span>
                  )}
                </span>
              </span>
              {quantity > 0 && (
                <span
                  key={quantity}
                  aria-hidden
                  className="pop type-heading text-2xl tabular-nums"
                >
                  {quantity}
                </span>
              )}
            </button>
            {quantity > 0 && (
              <IconButton
                variant="ghost"
                label={`One ${name} fewer`}
                className="mr-1.5"
                onClick={() => set(quantity - 1)}
              >
                <Minus />
              </IconButton>
            )}
          </li>
        );
      })}
    </ul>
  );
}
