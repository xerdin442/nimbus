'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Banknote, ChevronDown, CreditCard, X } from 'lucide-react';
import { useState } from 'react';
import { Field, FormError } from '@/components/shared/field';
import { LoadingButton } from '@/components/shared/loading-button';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { reservationsKey } from '@/hooks/use-reservations';
import { showtimeSeatsKey, showtimesKey } from '@/hooks/use-showtimes';
import { api } from '@/lib/api';
import { ApiError } from '@/lib/api-client';
import { errorMessage } from '@/lib/errors';
import { formatMoney, likelyCash, parsePrice } from '@/lib/money';
import { type PickableSeat, seatName } from '@/lib/seat-picking';
import { useModeStore } from '@/lib/store';
import type { Reservation, SaleInput, ShowtimeView } from '@/lib/types';
import { cn } from '@/lib/utils';

const METHODS = [
  { method: 'cash', label: 'Cash', icon: Banknote },
  { method: 'pos', label: 'Card machine', icon: CreditCard },
] as const;

/** Works out the change. The API only needs to know that it was cash. */
function CashHelper({
  total,
  currency,
  received,
  onChange,
}: {
  total: number;
  currency: ShowtimeView['currency'];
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

function CustomerFields({
  customer,
  onChange,
}: {
  customer: Customer;
  onChange: (customer: Customer) => void;
}) {
  const field = (name: keyof Customer) => ({
    value: customer[name],
    autoComplete: 'off',
    onChange: (event: React.ChangeEvent<HTMLInputElement>) =>
      onChange({ ...customer, [name]: event.target.value }),
  });

  return (
    <details className="group/details">
      <summary className="flex cursor-pointer list-none items-center justify-between rounded-sm text-sm font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
        Add customer details
        <ChevronDown
          aria-hidden
          className="size-4 shrink-0 transition-transform group-open/details:rotate-180"
        />
      </summary>
      <div className="grid gap-4 pt-4">
        <Field label="Name">
          <Input maxLength={100} {...field('name')} />
        </Field>
        <Field label="Email">
          <Input type="email" maxLength={254} {...field('email')} />
        </Field>
        <Field
          label="Phone"
          hint="Helps you find the booking later. Nothing is sent to them."
        >
          <Input type="tel" maxLength={30} {...field('phone')} />
        </Field>
      </div>
    </details>
  );
}

const NOBODY = { name: '', email: '', phone: '' };
type Customer = typeof NOBODY;

export interface Sale {
  reservation: Reservation;
  /** Cash to hand back, in minor units. */
  change: number;
}

/** The sale as a ticket: what they're getting, a perforation, then how they pay. */
export function Till({
  id,
  showtime,
  picked,
  lost,
  onPick,
  onSold,
}: {
  id: string;
  showtime: ShowtimeView;
  picked: PickableSeat[];
  /** Picked here, then sold somewhere else before it was paid for. */
  lost: PickableSeat[];
  onPick: (seats: PickableSeat[]) => void;
  onSold: (sale: Sale) => void;
}) {
  const mode = useModeStore((state) => state.mode);
  const queryClient = useQueryClient();
  const [method, setMethod] = useState<SaleInput['method']>('cash');
  const [received, setReceived] = useState('');
  const [customer, setCustomer] = useState(NOBODY);

  const { currency } = showtime;
  const total = picked.reduce((sum, { price }) => sum + price, 0);
  const cash = method === 'cash' ? parsePrice(received) : null;
  const isShort = cash !== null && cash < total;

  const sell = useMutation({
    mutationFn: () => {
      const details = Object.entries(customer)
        .map(([name, value]) => [name, value.trim()])
        .filter(([, value]) => value);
      return api.reservations.sell(mode, {
        showtimeId: showtime.id,
        seatIds: picked.map((seat) => seat.id),
        method,
        ...(details.length && { customer: Object.fromEntries(details) }),
      });
    },
    onSuccess: (reservation) =>
      onSold({ reservation, change: cash === null ? 0 : cash - total }),
    // Either way the room has changed.
    onSettled: () => {
      for (const queryKey of [
        reservationsKey(mode),
        showtimesKey(mode),
        showtimeSeatsKey(mode, showtime.id),
      ]) {
        void queryClient.invalidateQueries({ queryKey });
      }
    },
  });
  const isLostSeat =
    sell.error instanceof ApiError && sell.error.code === 'seats_unavailable';

  return (
    <form
      id={id}
      className="scroll-mt-4 [--notch:12px] lg:sticky lg:top-6"
      onSubmit={(event) => {
        event.preventDefault();
        sell.mutate();
      }}
    >
      <div className="grid gap-4 rounded-t-xl bg-card p-5 pb-7 tear-bottom sm:p-6 sm:pb-7">
        <h2 className="text-xl font-semibold">
          {picked.length
            ? `${picked.length} ${picked.length === 1 ? 'ticket' : 'tickets'}`
            : 'No seats yet'}
        </h2>
        {picked.length ? (
          <ul className="flex flex-wrap gap-2">
            {picked.map((seat) => (
              <li key={seat.id} className="pop">
                <button
                  type="button"
                  aria-label={`Let go of ${seatName(seat)}`}
                  onClick={() =>
                    onPick(picked.filter((item) => item.id !== seat.id))
                  }
                  className="flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-secondary pr-2 pl-3 font-semibold outline-none hover:bg-foreground hover:text-background focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  {seatName(seat)}
                  <X aria-hidden className="size-3.5" />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground">
            Tap a seat and the rest of the party sits beside it.
          </p>
        )}
        {lost.length > 0 && (
          <p role="alert" className="text-sm text-destructive">
            {lost.map(seatName).join(', ')} {lost.length === 1 ? 'has' : 'have'}{' '}
            just been taken. Pick again.
          </p>
        )}
        <p className="flex items-baseline justify-between">
          Total
          <span key={total} className="pop type-heading text-4xl tabular-nums">
            {formatMoney(total, currency)}
          </span>
        </p>
      </div>
      <div className="grid gap-5 rounded-b-xl border-t-2 border-dashed border-background bg-card p-5 pt-7 tear-top sm:p-6 sm:pt-7">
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
                onChange={() => setMethod(value)}
              />
              <Icon aria-hidden className="size-5" />
              {label}
            </label>
          ))}
        </fieldset>
        {method === 'cash' && total > 0 && (
          <CashHelper
            total={total}
            currency={currency}
            received={received}
            onChange={setReceived}
          />
        )}
        <CustomerFields customer={customer} onChange={setCustomer} />
        <FormError
          message={
            sell.error && !isLostSeat ? errorMessage(sell.error) : undefined
          }
        />
        <LoadingButton
          type="submit"
          size="lg"
          disabled={!picked.length || isShort}
          loading={sell.isPending}
        >
          {method === 'cash' ? 'Cash taken, issue ' : 'Card paid, issue '}
          {picked.length === 1 ? 'ticket' : 'tickets'}
        </LoadingButton>
      </div>
    </form>
  );
}
