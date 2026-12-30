'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { Choice } from '@/components/settings/choice';
import { FormError } from '@/components/shared/field';
import { LoadingButton } from '@/components/shared/loading-button';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { usePlatformChange } from '@/hooks/use-platform';
import { errorMessage } from '@/lib/errors';
import { platformApi } from '@/lib/platform-api';
import { laterDate } from '@/lib/platform-cinemas';
import { formatDay } from '@/lib/schedule';
import type { PlatformCinemaView, Subscription } from '@/lib/types';

const DAYS = [3, 7, 14];
/** The API allows no date further away. */
const MAX_WAIT_MS = 30 * 24 * 60 * 60_000;

export function ExtendDeadline({
  cinema: { id, name },
  subscription,
}: {
  cinema: PlatformCinemaView;
  subscription: Subscription;
}) {
  const [openedAt, setOpenedAt] = useState<number | null>(null);
  const [days, setDays] = useState(DAYS[1]);
  const give = usePlatformChange(
    platformApi.extendPaymentDeadline,
    (_, { until }: { id: string; until: string }) => {
      toast.success(`${name} has until ${formatDay(until)} to pay`);
      setOpenedAt(null);
    },
  );
  const isOff = subscription.status === 'suspended';
  const choices = DAYS.map((count) => ({
    count,
    until: laterDate(subscription, count, openedAt ?? 0),
  })).filter(({ until }) => Date.parse(until) - (openedAt ?? 0) <= MAX_WAIT_MS);
  const chosen = choices.find(({ count }) => count === days) ?? choices.at(-1);

  return (
    <Dialog
      open={openedAt !== null}
      onOpenChange={(isOpen) => {
        give.reset();
        setDays(DAYS[1]);
        setOpenedAt(isOpen ? Date.now() : null);
      }}
    >
      <DialogTrigger render={<Button size="sm" />}>
        Give more time to pay
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Give more time to pay</DialogTitle>
          <DialogDescription>
            {isOff
              ? `Live sales open again now, and stop on the new date if ${name} hasn’t paid.`
              : `Live sales stop on the new date if ${name} hasn’t paid.`}{' '}
            We’ll email them.
          </DialogDescription>
        </DialogHeader>
        {chosen ? (
          <form
            className="grid gap-5"
            onSubmit={(event) => {
              event.preventDefault();
              give.mutate({ id, until: chosen.until });
            }}
          >
            <fieldset className="grid gap-2">
              <legend className="sr-only">How much longer</legend>
              {choices.map(({ count, until }) => (
                <Choice
                  key={count}
                  type="radio"
                  name="extension"
                  label={isOff ? `${count} days` : `${count} more days`}
                  hint={`Until ${formatDay(until)}`}
                  checked={count === chosen.count}
                  onChange={() => setDays(count)}
                />
              ))}
            </fieldset>
            <FormError
              message={give.error ? errorMessage(give.error) : undefined}
            />
            <LoadingButton type="submit" loading={give.isPending}>
              Give until {formatDay(chosen.until)}
            </LoadingButton>
          </form>
        ) : (
          <p>They already have nearly 30 days, the longest you can give.</p>
        )}
      </DialogContent>
    </Dialog>
  );
}
