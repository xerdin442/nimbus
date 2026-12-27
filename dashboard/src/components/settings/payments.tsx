'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { ConnectPaystackDialog } from '@/components/onboarding/connect-paystack-dialog';
import { FormError } from '@/components/shared/field';
import { LoadingButton } from '@/components/shared/loading-button';
import { Button } from '@/components/ui/button';
import { Dialog, DialogTrigger } from '@/components/ui/dialog';
import { paymentsKey, usePaymentConfig } from '@/hooks/use-settings';
import { api } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { formatDay } from '@/lib/schedule';
import type { Lamp } from '@/lib/settings';
import { useModeStore } from '@/lib/store';
import type { Mode, PaymentConfig } from '@/lib/types';
import { cn } from '@/lib/utils';
import { LampLight } from './lamp';
import { Loaded, Section, SettingsPage } from './section';

/** The three things online sales wait for, wired together. Each lights once the one before it has. */
function SignalPath({ config }: { config: PaymentConfig | null }) {
  const isKeyGood = config?.status === 'verified';
  const isHeard = isKeyGood && config.isWebhookVerified;
  const stops: { label: string; lamp: Lamp }[] = [
    {
      label: 'Paystack key works',
      lamp: isKeyGood ? 'on' : config ? 'attention' : 'off',
    },
    { label: 'Paystack can reach Nimbus', lamp: isHeard ? 'on' : 'off' },
    { label: 'Online sales are open', lamp: isHeard ? 'on' : 'off' },
  ];

  return (
    <ol className="grid gap-x-3 sm:grid-cols-3">
      {stops.map(({ label, lamp }, i) => (
        <li
          key={label}
          className="flex items-center gap-3 max-sm:min-h-11 sm:grid sm:gap-3"
        >
          <span className="flex items-center gap-3">
            <LampLight lamp={lamp} className="size-4" />
            {i < stops.length - 1 && (
              <span className="h-0.5 flex-1 overflow-hidden rounded-full bg-border max-sm:hidden">
                {stops[i + 1].lamp === 'on' && (
                  <span
                    className="wire block size-full bg-tungsten"
                    style={{ '--turn': i } as React.CSSProperties}
                  />
                )}
              </span>
            )}
          </span>
          <span
            className={cn(
              'font-semibold',
              lamp !== 'on' && 'text-muted-foreground',
            )}
          >
            {label}
            {lamp !== 'on' && <span className="sr-only"> (not yet)</span>}
          </span>
        </li>
      ))}
    </ol>
  );
}

function KeySection({
  mode,
  config,
}: {
  mode: Mode;
  config: PaymentConfig | null;
}) {
  const [open, setOpen] = useState(false);
  const isBroken = config?.status === 'broken';

  return (
    <Section title="Paystack key">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 flex-1 basis-64">
          {config ? (
            <>
              <p className="font-semibold">Key ending {config.last4}</p>
              {isBroken ? (
                <p className="text-destructive">
                  Paystack turned this key down, so online sales have stopped.
                  Connect a new one.
                </p>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Connected {formatDay(config.verifiedAt)}
                </p>
              )}
            </>
          ) : (
            <p className="max-w-[52ch] text-muted-foreground">
              {mode === 'test'
                ? 'Connect your test key to take pretend payments with Paystack’s test cards.'
                : 'Connect your live key and ticket money goes straight into your Paystack account.'}
            </p>
          )}
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger
            render={
              <Button variant={config && !isBroken ? 'outline' : 'default'} />
            }
          >
            {config ? 'Replace key' : 'Connect Paystack'}
          </DialogTrigger>
          <ConnectPaystackDialog mode={mode} onDone={() => setOpen(false)} />
        </Dialog>
      </div>
    </Section>
  );
}

function WebhookSection({
  mode,
  config,
}: {
  mode: Mode;
  config: PaymentConfig;
}) {
  const queryClient = useQueryClient();
  const verify = useMutation({
    mutationFn: () => api.payments.verifyWebhook(mode),
    onSuccess: (updated) =>
      queryClient.setQueryData(paymentsKey(mode), updated),
  });

  return (
    <Section title="Webhook">
      {config.isWebhookVerified ? (
        <p role="status" className="max-w-[60ch] text-muted-foreground">
          Nimbus added its webhook to your Paystack account, and Paystack
          reached it on {formatDay(config.webhookVerifiedAt!)}.
        </p>
      ) : (
        <div className="grid justify-items-start gap-4">
          <p className="max-w-[60ch]">
            Nimbus adds a webhook to your Paystack account, so it hears about
            each payment. That didn’t work when you connected the key. Online
            sales open once it does.
          </p>
          <FormError
            message={verify.error ? errorMessage(verify.error) : undefined}
          />
          <LoadingButton
            loading={verify.isPending}
            onClick={() => verify.mutate()}
          >
            Try again
          </LoadingButton>
        </div>
      )}
    </Section>
  );
}

export function Payments() {
  const mode = useModeStore((state) => state.mode);
  const config = usePaymentConfig();

  return (
    <SettingsPage
      title="Payments"
      intro={`Customers pay on your site through your own Paystack account.${mode === 'test' ? ' This is test mode, and live mode is set up separately.' : ''}`}
    >
      <Loaded query={config} what="Your payments">
        {(data) => (
          <>
            <SignalPath key={mode} config={data} />
            <KeySection key={`key ${mode}`} mode={mode} config={data} />
            {data?.status === 'verified' && (
              <WebhookSection
                key={`webhook ${mode}`}
                mode={mode}
                config={data}
              />
            )}
          </>
        )}
      </Loaded>
    </SettingsPage>
  );
}
