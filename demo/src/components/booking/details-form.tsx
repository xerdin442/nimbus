'use client';

import { useState } from 'react';
import { LoadingButton } from '@/components/loading-button';
import { Input } from '@/components/ui/input';
import { customerSchema } from '@/lib/reservation-input';
import { IS_MOCK } from '@/lib/site';
import type { ReservationInput } from '@/lib/types';

type Customer = ReservationInput['customer'];

const FIELDS = [
  { name: 'name', label: 'Name', type: 'text' },
  { name: 'email', label: 'Email', type: 'email' },
] as const;

export function DetailsForm({
  total,
  ticketCount,
  customer,
  isPaying,
  onChange,
  onPay,
}: {
  total: string;
  ticketCount: number;
  customer: Customer;
  isPaying: boolean;
  onChange: (customer: Customer) => void;
  onPay: (customer: Customer) => void;
}) {
  const [errors, setErrors] = useState<Partial<Customer>>({});

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const result = customerSchema.safeParse(customer);
    if (result.success) {
      setErrors({});
      onPay(result.data);
      return;
    }
    const found: Partial<Customer> = {};
    for (const { path, message } of result.error.issues) {
      found[path[0] as keyof Customer] ??= message;
    }
    setErrors(found);
    const first = FIELDS.find(({ name }) => found[name])!;
    event.currentTarget
      .querySelector<HTMLInputElement>(`[name=${first.name}]`)
      ?.focus();
  };

  return (
    <form noValidate onSubmit={submit} className="mt-6 space-y-5">
      {FIELDS.map(({ name, label, type }) => (
        <div key={name}>
          <label htmlFor={name} className="mb-1.5 block font-semibold">
            {label}
          </label>
          <Input
            id={name}
            name={name}
            type={type}
            autoComplete={name}
            value={customer[name]}
            onChange={(event) => {
              setErrors({ ...errors, [name]: undefined });
              onChange({ ...customer, [name]: event.target.value });
            }}
            aria-invalid={Boolean(errors[name])}
            aria-describedby={`${name}-hint`}
            className="h-13 bg-popover px-4"
          />
          <p
            id={`${name}-hint`}
            className="mt-1.5 text-sm text-muted-foreground empty:hidden"
          >
            {errors[name] ? (
              <span className="text-destructive">{errors[name]}</span>
            ) : (
              name === 'email' &&
              (IS_MOCK
                ? 'This demo doesn’t send emails.'
                : `We’ll send your ${ticketCount === 1 ? 'ticket' : 'tickets'} here too.`)
            )}
          </p>
        </div>
      ))}
      <div className="pt-2">
        <LoadingButton
          type="submit"
          loading={isPaying}
          className="h-14 w-full text-lg"
        >
          Pay {total}
        </LoadingButton>
        <p className="mt-3 text-center text-sm text-muted-foreground">
          {IS_MOCK
            ? 'This demo skips the payment and goes straight to your ticket.'
            : 'We’ll hold your seats while you pay securely on Paystack.'}
        </p>
      </div>
    </form>
  );
}
