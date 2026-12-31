'use client';

import { TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { LoadError } from '@/components/shared/load-error';
import { Seat } from '@/components/shared/seat';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { useRouter } from '@/hooks/use-navigation';
import { useSetup } from '@/hooks/use-setup';
import type { SetupStep, StepId } from '@/lib/setup-steps';
import { cn } from '@/lib/utils';
import { ConnectEmailDialog } from './connect-email-dialog';
import { ConnectPaystackDialog } from './connect-paystack-dialog';
import { CreateKeysDialog } from './create-keys-dialog';

const COPY: Record<
  StepId,
  { title: string; description: string; action: string; locked?: string }
> = {
  'test-payments': {
    title: 'Connect your Paystack test key',
    description: 'Take pretend payments with Paystack’s test cards.',
    action: 'Connect',
  },
  'test-keys': {
    title: 'Create test API keys',
    description:
      'Your developers use them to build ticket sales into your site.',
    action: 'Create keys',
  },
  'live-payments': {
    title: 'Connect your Paystack live key',
    description: 'Ticket money goes straight to your Paystack account.',
    action: 'Connect',
  },
  email: {
    title: 'Connect your email provider',
    description: 'Send tickets from your own address with Resend or Brevo.',
    action: 'Connect',
  },
  plan: {
    title: 'Choose a plan',
    description: 'Selling real tickets needs one. Test mode stays free.',
    action: 'See plans',
  },
  'live-keys': {
    title: 'Create live API keys',
    description: 'Swap them in for your test keys and you’re selling.',
    action: 'Create keys',
    locked: 'Opens once the three steps above are done.',
  },
};

function StepDialog({
  step,
  organizationName,
  onHold,
  onDone,
}: {
  step: Exclude<StepId, 'plan'>;
  organizationName: string;
  onHold: (hold: boolean) => void;
  onDone: () => void;
}) {
  switch (step) {
    case 'test-payments':
      return <ConnectPaystackDialog mode="test" onDone={onDone} />;
    case 'live-payments':
      return <ConnectPaystackDialog mode="live" onDone={onDone} />;
    case 'email':
      return (
        <ConnectEmailDialog
          organizationName={organizationName}
          onDone={onDone}
        />
      );
    case 'test-keys':
      return <CreateKeysDialog mode="test" onHold={onHold} onDone={onDone} />;
    case 'live-keys':
      return <CreateKeysDialog mode="live" onHold={onHold} onDone={onDone} />;
  }
}

function Step({
  step: { id, status },
  isNext,
  onStart,
}: {
  step: SetupStep;
  isNext: boolean;
  onStart: () => void;
}) {
  const { title, description, action, locked } = COPY[id];
  const isDone = status === 'done';
  const isBroken = status === 'broken';

  return (
    <li className="flex flex-wrap items-start gap-x-4 gap-y-3 py-5">
      {isBroken ? (
        <TriangleAlert
          aria-hidden
          className="size-6 shrink-0 text-destructive"
        />
      ) : (
        <Seat taken={isDone} />
      )}
      <div className="min-w-48 flex-1">
        <h3 className="font-semibold">
          {title}
          {isDone && <span className="sr-only"> (done)</span>}
        </h3>
        {!isDone && (
          <p
            className={cn(
              'mt-0.5 text-sm',
              isBroken ? 'text-destructive' : 'text-muted-foreground',
            )}
          >
            {isBroken
              ? 'Your provider rejected the saved key. Connect a new one.'
              : status === 'locked'
                ? locked
                : description}
          </p>
        )}
      </div>
      {(status === 'todo' || isBroken) && (
        <Button
          variant={isNext || isBroken ? 'default' : 'outline'}
          onClick={onStart}
          aria-label={`${isBroken ? 'Reconnect' : action}: ${title}`}
        >
          {isBroken ? 'Reconnect' : action}
        </Button>
      )}
    </li>
  );
}

function Track({
  title,
  steps,
  highlightNext,
  onStart,
}: {
  title: string;
  steps: SetupStep[];
  highlightNext: boolean;
  onStart: (id: StepId) => void;
}) {
  const next = highlightNext
    ? steps.find(({ status }) => status === 'todo')?.id
    : undefined;

  return (
    <section>
      <h2 className="flex items-baseline justify-between gap-4 border-b border-input pb-3 text-xl font-semibold">
        {title}
        <span className="text-sm font-normal text-muted-foreground">
          {steps.filter(({ status }) => status === 'done').length} of{' '}
          {steps.length} done
        </span>
      </h2>
      <ol className="divide-y">
        {steps.map((step) => (
          <Step
            key={step.id}
            step={step}
            isNext={step.id === next}
            onStart={() => onStart(step.id)}
          />
        ))}
      </ol>
    </section>
  );
}

/** The owner's path from a new account to selling real tickets. */
export function SetupGuide({ organizationName }: { organizationName: string }) {
  const router = useRouter();
  const { steps, error, retry } = useSetup();
  const [open, setOpen] = useState<StepId | null>(null);
  // Outlives `open` so the dialog keeps its content while it closes.
  const [shown, setShown] = useState<{
    step: Exclude<StepId, 'plan'>;
    id: number;
  } | null>(null);

  const [held, setHeld] = useState(false);

  const start = (step: StepId) => {
    if (step === 'plan') {
      router.push('/billing');
      return;
    }
    setShown((last) => ({ step, id: (last?.id ?? 0) + 1 }));
    setHeld(false);
    setOpen(step);
  };

  if (error && !steps) {
    return (
      <LoadError what="Your setup progress" error={error} onRetry={retry} />
    );
  }
  if (!steps) {
    return (
      <div className="grid gap-12 lg:grid-cols-2" aria-busy>
        <Skeleton className="h-64" />
        <Skeleton className="h-64" />
      </div>
    );
  }

  const testingReady = steps.test.every(({ status }) => status === 'done');

  return (
    <>
      <div className="grid items-start gap-12 lg:grid-cols-2">
        <Track
          title="Start testing"
          steps={steps.test}
          highlightNext={!testingReady}
          onStart={start}
        />
        <Track
          title="Go live"
          steps={steps.live}
          highlightNext={testingReady}
          onStart={start}
        />
      </div>
      <Dialog
        open={open !== null}
        disablePointerDismissal
        onOpenChange={(isOpen) => {
          if (!isOpen && !held) setOpen(null);
        }}
      >
        {shown && (
          <StepDialog
            key={shown.id}
            step={shown.step}
            organizationName={organizationName}
            onHold={setHeld}
            onDone={() => setOpen(null)}
          />
        )}
      </Dialog>
    </>
  );
}
