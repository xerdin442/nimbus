'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Check } from 'lucide-react';
import { toast } from 'sonner';
import { LoadingButton } from '@/components/shared/loading-button';
import { reservationsKey } from '@/hooks/use-reservations';
import { api } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { formatMoney } from '@/lib/money';
import { formatMoment } from '@/lib/schedule';
import { useModeStore } from '@/lib/store';
import type { Reservation } from '@/lib/types';
import { SoldItems } from './sold-items';

/** The snacks that came with the tickets, handed over once. */
export function ReservationSnacks({
  reservation: { concessions, status, currency },
  timeZone,
  isCancelled = false,
}: {
  reservation: Reservation;
  timeZone: string;
  /** The showing was called off, so there's a refund to come. */
  isCancelled?: boolean;
}) {
  const mode = useModeStore((state) => state.mode);
  const queryClient = useQueryClient();
  const collect = useMutation({
    mutationFn: (id: string) => api.concessions.collect(mode, id),
    onError: (error) => toast.error(errorMessage(error)),
    // Another till may have got there first.
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: reservationsKey(mode) }),
  });
  if (!concessions) return null;

  const { id, items, total } = concessions;
  const collectedAt = collect.data?.collectedAt ?? concessions.collectedAt;
  const canCollect = !collectedAt && status === 'confirmed' && !isCancelled;

  return (
    <section className="grid gap-5">
      <h2 className="type-heading text-3xl">Snacks</h2>
      <div className="grid max-w-xl gap-5 rounded-xl bg-card p-5 sm:p-6">
        <SoldItems items={items} currency={currency} />
        <p className="flex items-baseline justify-between border-t pt-4">
          Paid for snacks
          <span className="type-heading text-2xl tabular-nums">
            {formatMoney(total, currency)}
          </span>
        </p>
        {collectedAt ? (
          <p
            role="status"
            className="pop flex items-center gap-2 justify-self-start font-semibold"
          >
            <Check aria-hidden className="size-5" />
            Collected {formatMoment(timeZone, collectedAt)}
          </p>
        ) : canCollect ? (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="text-muted-foreground">Not collected yet</p>
            <LoadingButton
              loading={collect.isPending}
              onClick={() => collect.mutate(id)}
            >
              Mark as collected
            </LoadingButton>
          </div>
        ) : (
          <p className="text-muted-foreground">
            {status === 'pending'
              ? 'Ready to collect once it’s paid for.'
              : 'Never collected'}
          </p>
        )}
      </div>
    </section>
  );
}
