'use client';

import { Banknote, CreditCard } from 'lucide-react';
import { Field } from '@/components/shared/field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { formatMoney, likelyCash, parsePrice } from '@/lib/money';
import type { Currency, SaleInput } from '@/lib/types';
import { cn } from '@/lib/utils';

const METHODS = [
  { method: 'cash', label: 'Cash', icon: Banknote },
  { method: 'pos', label: 'Card machine', icon: CreditCard },
] as const;

/** Works out the change. The API only needs to know that it was cash. */
export function CashHelper({
  total,
  currency,
  received,
  onChange,
}: {
  total: number;
  currency: Currency;
  received: string;
  onChange: (received: string) => void;
}) {
  const amount = parsePrice(received);
  const change = amount === null ? null : amount - total;

  return (
    <div className="grid gap-3">
      <Field
        label="Cash received"
        hint={change === null ? 'Optional. Works out the change.' : undefined}
      >
        <Input
          inputMode="decimal"
          autoComplete="off"
          value={received}
          onChange={(event) => onChange(event.target.value)}
        />
      </Field>
      <div className="flex flex-wrap gap-2">
        {likelyCash(total).map((cash) => (
          <Button
            key={cash}
            type="button"
            variant="outline"
            size="sm"
            className="tabular-nums"
            onClick={() => onChange(String(cash / 100))}
          >
            {formatMoney(cash, currency)}
          </Button>
        ))}
      </div>
      {change !== null && (
        <p aria-live="polite" className="flex items-baseline justify-between">
          {change < 0 ? 'Still to pay' : 'Change to give'}
          <span
            key={change}
            className={cn(
              'pop type-heading text-2xl tabular-nums',
              change < 0 && 'text-destructive',
            )}
          >
            {formatMoney(Math.abs(change), currency)}
          </span>
        </p>
      )}
    </div>
  );
}

export function PaymentMethod({
  method,
  onChange,
}: {
  method: SaleInput['method'];
  onChange: (method: SaleInput['method']) => void;
}) {
  return (
    <fieldset className="grid grid-cols-2 gap-2">
      <legend className="sr-only">How they’re paying</legend>
      {METHODS.map(({ method: value, label, icon: Icon }) => (
        <label
          key={value}
          className="relative grid cursor-pointer justify-items-center gap-1.5 rounded-lg border border-input py-3 text-sm font-semibold transition-colors hover:bg-secondary has-checked:border-foreground has-checked:bg-foreground has-checked:text-background has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
        >
          <input
            type="radio"
            name="method"
            className="sr-only"
            checked={method === value}
            onChange={() => onChange(value)}
          />
          <Icon aria-hidden className="size-5" />
          {label}
        </label>
      ))}
    </fieldset>
  );
}
