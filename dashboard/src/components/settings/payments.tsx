'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ConnectPaystackDialog } from '@/components/onboarding/connect-paystack-dialog';
import { CopyValue } from '@/components/shared/copy-value';
import { FormError } from '@/components/shared/field';
import { LoadingButton } from '@/components/shared/loading-button';
import { Button } from '@/components/ui/button';
import { Dialog, DialogTrigger } from '@/components/ui/dialog';
import { useSession } from '@/hooks/use-session';
import { paymentsKey, usePaymentConfig } from '@/hooks/use-settings';
import { api } from '@/lib/api';
import { API_URL } from '@/lib/api-client';
import { errorMessage } from '@/lib/errors';
import { formatDay } from '@/lib/schedule';
import { type Lamp, paystackWebhookUrl } from '@/lib/settings';
import { useModeStore } from '@/lib/store';
import type { Mode, PaymentConfig } from '@/lib/types';
import { cn } from '@/lib/utils';
import { LampLight } from './lamp';
import { Loaded, Section, SettingsPage } from './section';

const CHECK_EVERY_MS = 2000;
const GIVE_UP_MS = 60_000;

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

function VerifyWebhook({ mode, hasPaid }: { mode: Mode; hasPaid: boolean }) {
  const queryClient = useQueryClient();
  const [hasGivenUp, setGivenUp] = useState(false);
  const isWaiting = hasPaid && !hasGivenUp;

  usePaymentConfig(isWaiting ? CHECK_EVERY_MS : undefined);
  useEffect(() => {
    if (!hasPaid) return;
    const timer = setTimeout(() => setGivenUp(true), GIVE_UP_MS);
    return () => clearTimeout(timer);
  }, [hasPaid]);

  const verify = useMutation({
    mutationFn: () => api.payments.verifyWebhook(mode),
    onSuccess: ({ authorizationUrl }) =>
      authorizationUrl
        ? window.location.assign(authorizationUrl)
        : queryClient.invalidateQueries({ queryKey: paymentsKey(mode) }),
  });

  if (isWaiting) {
    return (
      <p role="status" className="flex items-center gap-3 font-semibold">
        <Loader2 aria-hidden className="size-5 animate-spin" />
        Waiting to hear from Paystack
      </p>
    );
  }
  return (
    <div className="grid justify-items-start gap-4">
      <p className="max-w-[60ch]">
        {hasPaid
          ? 'Paystack hasn’t called yet. Check that the address above is saved in Paystack exactly as it’s written here, then try again.'
          : 'Once it’s saved in Paystack, make one small payment to check that it works. Online sales open when we’re able to confirm that Paystack can notify us about payments.'}{' '}
        {mode === 'live' &&
          'It’s real money, paid into your own Paystack account.'}
      </p>
      <FormError
        message={verify.error ? errorMessage(verify.error) : undefined}
      />
      <LoadingButton
        loading={verify.isPending || verify.isSuccess}
        onClick={() => verify.mutate()}
      >
        {hasPaid ? 'Pay and check again' : 'Pay and check'}
      </LoadingButton>
    </div>
  );
}

function WebhookSection({
  organizationId,
  mode,
  config,
  hasPaid,
}: {
  organizationId: string;
  mode: Mode;
  config: PaymentConfig;
  hasPaid: boolean;
}) {
  return (
    <Section title="Webhook">
      <p className="max-w-[60ch] text-muted-foreground">
        Paystack tells Nimbus about each payment at this address. In Paystack,
        open Settings, then API Keys & Webhooks, and paste it as your {mode}{' '}
        webhook URL.
      </p>
      <CopyValue
        value={paystackWebhookUrl(API_URL, organizationId, mode)}
        label="webhook URL"
      />
      {config.isWebhookVerified ? (
        <p role="status" className="font-semibold">
          It works. Paystack first reached Nimbus{' '}
          {formatDay(config.webhookVerifiedAt!)}.
        </p>
      ) : (
        <VerifyWebhook mode={mode} hasPaid={hasPaid} />
      )}
    </Section>
  );
}

export function Payments() {
  const mode = useModeStore((state) => state.mode);
  const { data: session } = useSession();
  // Paystack adds this when it sends someone back from the verification payment.
  const hasPaid = useSearchParams().has('reference');
  const config = usePaymentConfig();
  const isVerified = config.data?.isWebhookVerified;

  useEffect(() => {
    if (hasPaid && isVerified) window.history.replaceState(null, '', '?');
  }, [hasPaid, isVerified]);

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
                organizationId={session!.organization!.id}
                mode={mode}
                config={data}
                hasPaid={hasPaid}
              />
            )}
          </>
        )}
      </Loaded>
    </SettingsPage>
  );
}
