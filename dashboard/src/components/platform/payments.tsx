'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { Loaded, SettingsPage } from '@/components/settings/section';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { Field, FormError } from '@/components/shared/field';
import { LoadingButton } from '@/components/shared/loading-button';
import { StatusDot } from '@/components/shared/status-dot';
import { TextLink } from '@/components/shared/text-link';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  usePlatformChange,
  usePlatformPayments,
  usePlatformSession,
} from '@/hooks/use-platform';
import { errorMessage, paymentReason } from '@/lib/errors';
import { platformApi } from '@/lib/platform-api';
import { paymentTitle } from '@/lib/platform-payments';
import type { PlatformCinemaSummary, PlatformPayment } from '@/lib/types';
import { cn } from '@/lib/utils';
import { CinemaPicker } from './cinema-picker';
import { ago, ARRIVES, toastError, turnDelay } from './rows';

const PAGE_SIZE = 20;

const senderOf = ({ customerEmail }: PlatformPayment) =>
  customerEmail ?? 'this customer';

function MatchDialog({ payment }: { payment: PlatformPayment }) {
  const [open, setOpen] = useState(false);
  const [cinema, setCinema] = useState<PlatformCinemaSummary | null>(null);
  const [isMissing, setIsMissing] = useState(false);
  const match = usePlatformChange(
    platformApi.matchPayment,
    ({ failed }, { cinema: { name } }) => {
      setOpen(false);
      if (failed) {
        toast.error(`Matched to ${name}, but not finished`, {
          description: 'What’s left is still listed, with the reason.',
        });
      } else {
        toast.success(`Matched to ${name}`);
      }
    },
  );
  const current =
    cinema?.subscription?.status === 'cancelled' ? null : cinema?.subscription;

  return (
    <Dialog
      open={open}
      onOpenChange={(isOpen) => {
        match.reset();
        setCinema(null);
        setIsMissing(false);
        setOpen(isOpen);
      }}
    >
      <DialogTrigger render={<Button size="sm" />}>
        Match to a cinema
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Match to a cinema</DialogTitle>
          <DialogDescription>
            Everything waiting from {senderOf(payment)} goes to the cinema you
            choose, and so do their renewals. You can’t undo this.
          </DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="grid gap-5"
          onSubmit={(event) => {
            event.preventDefault();
            setIsMissing(!cinema);
            if (cinema) match.mutate({ id: payment.id, cinema });
          }}
        >
          <Field
            label="Cinema"
            error={isMissing ? 'Choose a cinema from the list' : undefined}
          >
            <CinemaPicker
              value={cinema}
              onChange={(picked) => {
                setCinema(picked);
                setIsMissing(false);
              }}
            />
          </Field>
          {current && (
            <p className="rounded-lg bg-secondary p-4 text-sm">
              {cinema!.name} is already on {current.plan.name}. Check that this
              is theirs, because it can replace that plan.
            </p>
          )}
          <FormError
            message={match.error ? errorMessage(match.error) : undefined}
          />
          <LoadingButton type="submit" loading={match.isPending}>
            {cinema ? `Match to ${cinema.name}` : 'Match'}
          </LoadingButton>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function RetryButton({
  payment: { id, cinema },
}: {
  payment: PlatformPayment;
}) {
  const retry = usePlatformChange(platformApi.retryPayment, () =>
    toast.success(`${cinema!.name}’s payment went through`),
  );
  return (
    <LoadingButton
      size="sm"
      loading={retry.isPending}
      onClick={() => retry.mutate(id, { onError: toastError })}
    >
      Try again
    </LoadingButton>
  );
}

function IgnoreButton({ payment }: { payment: PlatformPayment }) {
  const [open, setOpen] = useState(false);
  const ignore = usePlatformChange(platformApi.ignorePayment, () => {
    setOpen(false);
    toast.success('Payment ignored');
  });

  return (
    <ConfirmDialog
      trigger={
        <Button variant="ghost" size="sm">
          Ignore
        </Button>
      }
      title="Ignore this payment?"
      description={
        payment.cinema
          ? `It leaves this list, and nothing changes for ${payment.cinema.name}. Nobody is refunded.`
          : 'Do this if it isn’t for Nimbus, or you’ve dealt with it in Paystack. It leaves this list, and nobody is refunded.'
      }
      action="Ignore"
      error={ignore.error ? errorMessage(ignore.error) : undefined}
      pending={ignore.isPending}
      open={open}
      onOpenChange={(isOpen) => {
        ignore.reset();
        setOpen(isOpen);
      }}
      onConfirm={() => ignore.mutate(payment.id)}
    />
  );
}

function PaymentRow({
  payment,
  canEdit,
  turn,
}: {
  payment: PlatformPayment;
  canEdit: boolean;
  turn: number;
}) {
  const { cinema, planName, planCode, customerEmail, reference } = payment;

  return (
    <li
      className={cn(
        'grid gap-x-8 gap-y-3 py-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center',
        ARRIVES,
      )}
      style={turnDelay(turn)}
    >
      <div className="grid min-w-0 gap-1">
        <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="text-lg font-semibold">{paymentTitle(payment)}</span>
          <StatusDot
            tone={cinema ? 'bad' : 'waiting'}
            label={cinema ? 'Didn’t go through' : 'No cinema found'}
          />
        </p>
        <p className="wrap-anywhere">
          {cinema ? (
            <TextLink href={`/platform/cinemas/${cinema.id}`}>
              {cinema.name}
            </TextLink>
          ) : (
            (customerEmail ?? 'Paystack didn’t give an email')
          )}
          {planName && `, for ${planName}`}
        </p>
        {cinema ? (
          <p className="wrap-anywhere text-muted-foreground">
            {paymentReason(payment.error)}
          </p>
        ) : (
          !planName &&
          planCode && (
            <p className="wrap-anywhere text-muted-foreground">
              No plan in Nimbus has its code, {planCode}.
            </p>
          )
        )}
        <p className="text-sm wrap-anywhere text-muted-foreground">
          {ago(payment.createdAt)}
          {reference && `, reference ${reference}`}
        </p>
      </div>
      {canEdit && (
        <div className="flex flex-wrap items-center gap-2 max-sm:flex-row-reverse max-sm:justify-end">
          <IgnoreButton payment={payment} />
          {cinema ? (
            <RetryButton payment={payment} />
          ) : (
            <MatchDialog payment={payment} />
          )}
        </div>
      )}
    </li>
  );
}

export function Payments() {
  const { data: session } = usePlatformSession();
  const list = usePlatformPayments();
  if (!session) return null;

  return (
    <SettingsPage
      title="Payments"
      intro={
        <>
          Nimbus handles subscription payments by itself. These are the ones it
          couldn’t match to a cinema or finish.
          {!session.isSuperAdmin && ' Only the super admin can deal with them.'}
        </>
      }
    >
      <Loaded query={list} what="The payments">
        {({ pages }) => (
          <div className="grid gap-3">
            {pages[0].meta.total === 0 ? (
              <p role="status" className="border-y py-10 text-lg">
                Nothing is waiting for you.
              </p>
            ) : (
              <ul className="divide-y border-y">
                {pages
                  .flatMap(({ data }) => data)
                  .map((payment, index) => (
                    <PaymentRow
                      key={payment.id}
                      payment={payment}
                      canEdit={session.isSuperAdmin}
                      turn={index % PAGE_SIZE}
                    />
                  ))}
              </ul>
            )}
            {list.hasNextPage && (
              <LoadingButton
                variant="outline"
                className="mt-2 justify-self-center"
                loading={list.isFetchingNextPage}
                onClick={() => void list.fetchNextPage()}
              >
                Show more
              </LoadingButton>
            )}
          </div>
        )}
      </Loaded>
    </SettingsPage>
  );
}
