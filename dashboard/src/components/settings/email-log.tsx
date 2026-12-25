'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { LoadingButton } from '@/components/shared/loading-button';
import { StatusDot, type Tone } from '@/components/shared/status-dot';
import { TextLink } from '@/components/shared/text-link';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { NativeSelect } from '@/components/ui/native-select';
import { emailLogKey, useEmailLog } from '@/hooks/use-settings';
import { api } from '@/lib/api';
import {
  canRetryEmail,
  EMAIL_FAILURES,
  EMAIL_STATUS_LABELS,
  EMAIL_TYPE_LABELS,
} from '@/lib/emails';
import { errorMessage } from '@/lib/errors';
import { formatMoment } from '@/lib/schedule';
import { useModeStore } from '@/lib/store';
import { browserTimeZone } from '@/lib/time-zones';
import {
  EMAIL_STATUSES,
  EMAIL_TYPES,
  type EmailDelivery,
  type EmailStatus,
  type EmailType,
  type Mode,
} from '@/lib/types';
import { Log } from './log';
import { Loaded, SettingsPage } from './section';

const TONES: Record<EmailStatus, Tone> = {
  sent: 'good',
  queued: 'waiting',
  failed: 'bad',
  skipped: 'over',
};

/** The email is a page of its own, always on white, so the app's scrollbar doesn't reach it. */
const EMAIL_SCROLLBAR =
  '<style>html{scrollbar-width:thin;scrollbar-color:#6f8f8b transparent}</style>';

function EmailRow({
  email,
  mode,
  onOpen,
}: {
  email: EmailDelivery;
  mode: Mode;
  onOpen: () => void;
}) {
  const queryClient = useQueryClient();
  const { id, type, to, status, failureReason, createdAt } = email;
  const retry = useMutation({
    mutationFn: () => api.emails.retry(mode, id),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: emailLogKey(mode) }),
    onError: (error) => toast.error(errorMessage(error)),
  });

  return (
    <li className="flex flex-wrap items-center gap-x-4">
      <button
        type="button"
        onClick={onOpen}
        className="group grid min-w-0 flex-1 cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-0.5 rounded-lg py-3 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50 sm:grid-cols-[7rem_minmax(0,1fr)_10rem_6rem]"
      >
        <span className="font-semibold underline decoration-transparent underline-offset-4 transition-colors group-hover:decoration-input">
          {EMAIL_TYPE_LABELS[type]}
        </span>
        <span className="min-w-0 max-sm:col-span-2 max-sm:row-start-2">
          <span className="block truncate">{to}</span>
          {failureReason && status === 'failed' && (
            <span className="block text-sm text-destructive">
              {EMAIL_FAILURES[failureReason]}
            </span>
          )}
        </span>
        <span className="text-sm text-muted-foreground max-sm:col-span-2 max-sm:row-start-3">
          {formatMoment(browserTimeZone(), createdAt)}
        </span>
        <span className="max-sm:col-start-2 max-sm:row-start-1">
          <StatusDot tone={TONES[status]} label={EMAIL_STATUS_LABELS[status]} />
        </span>
      </button>
      {/* Keeps its width when empty, so the columns line up. */}
      <div className="flex justify-end sm:w-24">
        {canRetryEmail(email) && (
          <LoadingButton
            variant="outline"
            size="sm"
            className="max-sm:mb-3"
            loading={retry.isPending}
            onClick={() => retry.mutate()}
            aria-label={`Send ${EMAIL_TYPE_LABELS[type].toLowerCase()} to ${to} again`}
          >
            Send again
          </LoadingButton>
        )}
      </div>
    </li>
  );
}

function Preview({ email, mode }: { email: EmailDelivery; mode: Mode }) {
  const preview = useQuery({
    queryKey: [...emailLogKey(mode), 'preview', email.id],
    queryFn: () => api.emails.preview(mode, email.id),
  });

  return (
    <DialogContent className="sm:max-w-2xl">
      <DialogHeader>
        <DialogTitle>
          {preview.data?.subject ?? EMAIL_TYPE_LABELS[email.type]}
        </DialogTitle>
        <DialogDescription className="wrap-anywhere">
          {email.status === 'sent' ? 'Sent to ' : 'For '}
          {email.to}.{' '}
          {email.failureReason && EMAIL_FAILURES[email.failureReason]}
        </DialogDescription>
      </DialogHeader>
      <Loaded query={preview} what="The email">
        {({ html }) => (
          // Sandboxed, so nothing in an email can run.
          <iframe
            title="The email"
            sandbox=""
            srcDoc={html + EMAIL_SCROLLBAR}
            className="h-[min(26rem,55dvh)] w-full rounded-lg bg-white p-3"
          />
        )}
      </Loaded>
      <p>
        <TextLink href={`/reservations/${email.reservationId}`}>
          See the reservation
        </TextLink>
      </p>
    </DialogContent>
  );
}

function RetryFailed({ mode }: { mode: Mode }) {
  const queryClient = useQueryClient();
  const retry = useMutation({
    mutationFn: () => api.emails.retryFailed(mode),
    onSuccess: async ({ retried }) => {
      await queryClient.invalidateQueries({ queryKey: emailLogKey(mode) });
      if (retried) {
        toast.success(
          retried === 1
            ? 'Sending one email again'
            : `Sending ${retried} emails again`,
        );
      } else {
        toast('Nothing to send again', {
          description: 'Another try won’t fix the emails that failed.',
        });
      }
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  return (
    <LoadingButton
      variant="outline"
      loading={retry.isPending}
      onClick={() => retry.mutate()}
    >
      Retry failed emails
    </LoadingButton>
  );
}

export function EmailLog() {
  const mode = useModeStore((state) => state.mode);
  const params = useSearchParams();
  const status = params.get('status') as EmailStatus | null;
  const type = params.get('type') as EmailType | null;
  const list = useEmailLog({
    ...(status && { status }),
    ...(type && { type }),
  });

  const [open, setOpen] = useState(false);
  // Outlives `open`, so the dialog keeps its content while it closes.
  const [shown, setShown] = useState<EmailDelivery | null>(null);

  const show = (name: string, value: string) => {
    const next = new URLSearchParams(window.location.search);
    if (value) next.set(name, value);
    else next.delete(name);
    window.history.replaceState(null, '', `?${next}`);
  };

  return (
    <SettingsPage
      title="Email log"
      intro={
        mode === 'test'
          ? 'Every email test bookings would have sent. Open one to see how it looks.'
          : 'Every email your customers were sent about their bookings.'
      }
    >
      <div className="grid gap-6">
        <div className="flex flex-wrap gap-3">
          <NativeSelect
            aria-label="Status"
            value={status ?? ''}
            onChange={(event) => show('status', event.target.value)}
          >
            <option value="">Any status</option>
            {EMAIL_STATUSES.map((value) => (
              <option key={value} value={value}>
                {EMAIL_STATUS_LABELS[value]}
              </option>
            ))}
          </NativeSelect>
          <NativeSelect
            aria-label="Kind"
            value={type ?? ''}
            onChange={(event) => show('type', event.target.value)}
          >
            <option value="">Every kind</option>
            {EMAIL_TYPES.map((value) => (
              <option key={value} value={value}>
                {EMAIL_TYPE_LABELS[value]}
              </option>
            ))}
          </NativeSelect>
          {status === 'failed' && list.data?.pages[0].meta.total ? (
            <RetryFailed mode={mode} />
          ) : null}
        </div>
        <Log
          list={list}
          what="The emails"
          one="email"
          many="emails"
          empty={
            status || type
              ? 'No emails match.'
              : 'No emails yet. They appear here once someone books online.'
          }
        >
          {(email) => (
            <EmailRow
              key={email.id}
              email={email}
              mode={mode}
              onOpen={() => {
                setShown(email);
                setOpen(true);
              }}
            />
          )}
        </Log>
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        {shown && <Preview email={shown} mode={mode} />}
      </Dialog>
    </SettingsPage>
  );
}
