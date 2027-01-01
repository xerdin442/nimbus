'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { Field } from '@/components/shared/field';
import { LoadError } from '@/components/shared/load-error';
import { LoadingButton } from '@/components/shared/loading-button';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { counterSalesKey, useCounterSales } from '@/hooks/use-concessions';
import { api } from '@/lib/api';
import { snacksText } from '@/lib/concessions';
import { errorMessage } from '@/lib/errors';
import { formatMoney } from '@/lib/money';
import { parseSearch } from '@/lib/reservations';
import { formatMoment } from '@/lib/schedule';
import { useModeStore } from '@/lib/store';
import type { CounterSale, Location } from '@/lib/types';
import { cn } from '@/lib/utils';

function RefundSale({ sale }: { sale: CounterSale }) {
  const mode = useModeStore((state) => state.mode);
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const money = formatMoney(sale.total, sale.currency);
  const refund = useMutation({
    mutationFn: () =>
      api.concessions.refund(mode, sale.id, note.trim() || undefined),
    onSuccess: async () => {
      setOpen(false);
      toast.success(`${money} refunded`);
      await queryClient.invalidateQueries({ queryKey: counterSalesKey(mode) });
    },
  });

  return (
    <ConfirmDialog
      trigger={
        <Button
          variant="destructive"
          size="sm"
          aria-label={`Refund order ${sale.code}`}
        >
          Refund
        </Button>
      }
      title={`Refund ${money}?`}
      description="This was paid at the counter, so hand the money back there. Stock counts stay as they are. This can’t be undone."
      action={`Refund ${money}`}
      dismiss="Keep it"
      error={refund.error ? errorMessage(refund.error) : undefined}
      pending={refund.isPending}
      open={open}
      onOpenChange={(isOpen) => {
        refund.reset();
        setOpen(isOpen);
      }}
      onConfirm={() => refund.mutate()}
    >
      <Field label="Reason" hint="Optional. Only your team sees it.">
        <Textarea
          rows={2}
          maxLength={500}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
      </Field>
    </ConfirmDialog>
  );
}

/** Snacks sold on their own, newest first, or the one with the code typed in. */
export function CounterSales({
  location,
  canRefund,
}: {
  location: Location;
  canRefund: boolean;
}) {
  const [text, setText] = useState('');
  const code = parseSearch(text)?.code ?? '';
  const isUnclear = text.trim() !== '' && !code;
  const list = useCounterSales(location.id, code);
  const sales = list.data?.pages.flatMap(({ data }) => data);

  return (
    <section className="grid gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="type-heading text-2xl sm:text-3xl">Snack sales</h2>
        <div className="relative w-full sm:w-72">
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            type="search"
            aria-label="Find a snack sale"
            placeholder="Order code"
            autoComplete="off"
            spellCheck={false}
            maxLength={8}
            value={text}
            onChange={(event) => setText(event.target.value)}
            className="pl-11"
          />
        </div>
      </div>
      {isUnclear ? (
        <p className="text-muted-foreground">
          Type the whole code. It’s eight letters and numbers.
        </p>
      ) : sales?.length ? (
        <>
          <ul className="grid gap-2.5 [--notch:10px]">
            {sales.map((sale, turn) => {
              const { id, items, total, currency, createdAt, refundedAt } =
                sale;
              return (
                <li
                  key={id}
                  className="served flex"
                  style={{ '--turn': turn } as React.CSSProperties}
                >
                  <span
                    className={cn(
                      'stub tear-right flex w-28 shrink-0 items-center justify-center rounded-l-lg bg-card font-semibold tracking-wide sm:w-36 sm:text-lg',
                      refundedAt && '-translate-x-1 -rotate-1 opacity-60',
                    )}
                  >
                    {sale.code}
                  </span>
                  <span
                    className={cn(
                      'tear-left flex min-w-0 flex-1 flex-wrap items-center gap-x-6 gap-y-2 rounded-r-lg border-l-2 border-dashed border-background bg-card px-4 py-3.5 sm:px-6',
                      refundedAt && 'text-muted-foreground',
                    )}
                  >
                    <span className="min-w-0 flex-1 basis-48">
                      <span className="block font-semibold wrap-anywhere">
                        {snacksText(items)}
                      </span>
                      <span className="block text-sm text-muted-foreground">
                        {formatMoment(location.timezone, createdAt)},{' '}
                        {sale.method === 'cash' ? 'cash' : 'card machine'}
                      </span>
                    </span>
                    <span className="font-semibold tabular-nums">
                      {formatMoney(total, currency)}
                    </span>
                    <span className="flex min-w-18 justify-end text-sm">
                      {refundedAt
                        ? 'Refunded'
                        : canRefund && <RefundSale sale={sale} />}
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
          {list.hasNextPage && (
            <LoadingButton
              variant="outline"
              className="justify-self-center"
              loading={list.isFetchingNextPage}
              onClick={() => void list.fetchNextPage()}
            >
              Show more
            </LoadingButton>
          )}
        </>
      ) : sales ? (
        <p role="status" className="text-muted-foreground">
          {code
            ? `No snack sale at ${location.name} has that code.`
            : 'Nothing sold yet.'}
        </p>
      ) : list.error ? (
        <LoadError
          what="The snack sales"
          error={list.error}
          onRetry={() => void list.refetch()}
        />
      ) : (
        <Skeleton aria-busy className="h-60" />
      )}
    </section>
  );
}
