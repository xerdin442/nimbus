'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { toast } from 'sonner';
import { LoadingButton } from '@/components/shared/loading-button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { menuKey } from '@/hooks/use-concessions';
import { api } from '@/lib/api';
import { ApiError } from '@/lib/api-client';
import { parseStock } from '@/lib/concessions';
import { errorMessage } from '@/lib/errors';
import { useModeStore } from '@/lib/store';
import type { ConcessionItem, StockInput } from '@/lib/types';
import { cn } from '@/lib/utils';

interface Draft {
  text: string;
  /** The count it was typed over. */
  from: number | null;
}

const textOf = (count: number | null) => count?.toString() ?? '';
const countText = (count: number | null) =>
  count === null ? 'not counted' : count.toLocaleString('en');

/** How many are left, and whether it's off sale. Anyone at the counter can change both. */
export function StockControl({ item }: { item: ConcessionItem }) {
  const mode = useModeStore((state) => state.mode);
  const queryClient = useQueryClient();
  const id = useId();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [changedTo, setChangedTo] = useState<number | null>();
  const queryKey = menuKey(mode, item.locationId);

  const change = useMutation({
    mutationFn: (input: StockInput) =>
      api.concessions.setStock(mode, item.id, input),
    onSuccess: (saved, { stockCount }) => {
      queryClient.setQueryData<ConcessionItem[]>(queryKey, (menu) =>
        menu?.map((other) => (other.id === saved.id ? saved : other)),
      );
      if (stockCount === undefined) return;
      setDraft(null);
      setChangedTo(undefined);
    },
    onError: (error) => {
      if (error instanceof ApiError && error.code === 'stock_changed') {
        // Saving again is then a choice made knowing the new number.
        const { stockCount } = error.details as { stockCount: number | null };
        setChangedTo(stockCount);
        setDraft((typed) => typed && { ...typed, from: stockCount });
        void queryClient.invalidateQueries({ queryKey });
      } else {
        toast.error(`${item.name} didn’t change`, {
          description: errorMessage(error),
        });
      }
    },
  });

  const text = draft?.text ?? textOf(item.stockCount);
  const wanted = text.trim() ? parseStock(text) : null;
  const isWrong = text.trim() !== '' && wanted === null;
  const isChanged = draft !== null && text !== textOf(draft.from);
  const reset = () => {
    setDraft(null);
    setChangedTo(undefined);
  };

  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-3">
        <form
          className="flex items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (!draft || !isChanged || isWrong || change.isPending) return;
            change.mutate({
              stockCount: wanted,
              previousStockCount: draft.from,
            });
          }}
        >
          <label htmlFor={`${id}-stock`} className="text-sm">
            In stock
          </label>
          <Input
            id={`${id}-stock`}
            inputMode="numeric"
            autoComplete="off"
            placeholder="Not counted"
            value={text}
            aria-invalid={isWrong || undefined}
            aria-describedby={`${id}-note`}
            onFocus={(event) => event.target.select()}
            onChange={({ target }) =>
              setDraft({
                text: target.value,
                from: draft ? draft.from : item.stockCount,
              })
            }
            onKeyDown={(event) => {
              if (event.key === 'Escape') reset();
            }}
            onBlur={() => {
              if (!isChanged) reset();
            }}
            className={cn(
              'h-9 tabular-nums placeholder:text-sm',
              // Makes room for the button, so the card stays as tall.
              isChanged ? 'w-16' : 'w-28',
            )}
          />
          {isChanged && (
            <LoadingButton
              type="submit"
              size="sm"
              className="pop h-9"
              disabled={isWrong}
              loading={
                change.isPending && change.variables.stockCount !== undefined
              }
              aria-label={`Save the stock of ${item.name}`}
            >
              Save
            </LoadingButton>
          )}
        </form>
        <label className="flex cursor-pointer items-center gap-2.5 text-sm">
          Sold out
          <Switch
            aria-label={`${item.name} is sold out`}
            checked={item.isSoldOut}
            disabled={change.isPending}
            onCheckedChange={(isSoldOut) => change.mutate({ isSoldOut })}
          />
        </label>
      </div>
      <p
        id={`${id}-note`}
        role="status"
        className="text-sm text-destructive empty:hidden"
      >
        {isWrong
          ? 'Use a whole number, or leave it empty to stop counting.'
          : isChanged &&
            changedTo !== undefined &&
            `It changed while you were typing and is now ${countText(changedTo)}. Save again to replace it.`}
      </p>
    </div>
  );
}
