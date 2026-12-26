'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ChevronDown } from 'lucide-react';
import { useState } from 'react';
import { useController, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { Field, FormError } from '@/components/shared/field';
import { LoadingButton } from '@/components/shared/loading-button';
import { StatusDot, type Tone } from '@/components/shared/status-dot';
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
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { Switch } from '@/components/ui/switch';
import {
  deliveriesKey,
  endpointsKey,
  useWebhookDeliveries,
  useWebhookEndpoints,
} from '@/hooks/use-settings';
import { api } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { formatMoment } from '@/lib/schedule';
import { type EndpointForm, endpointSchema } from '@/lib/schema';
import { useModeStore } from '@/lib/store';
import { browserTimeZone } from '@/lib/time-zones';
import {
  DELIVERY_STATUSES,
  type DeliveryStatus,
  type Mode,
  WEBHOOK_EVENTS,
  type WebhookDelivery,
  type WebhookEndpoint,
  type WebhookFilters,
} from '@/lib/types';
import { DELIVERY_LABELS, EVENT_HINTS, EVENT_LABELS } from '@/lib/webhooks';
import { Choice } from './choice';
import { Log } from './log';
import { Loaded, Section, SettingsPage } from './section';
import { SecretDialog } from './secret-dialog';

const TONES: Record<DeliveryStatus, Tone> = {
  success: 'good',
  pending: 'waiting',
  failed: 'bad',
};

const useReload = (mode: Mode) => {
  const queryClient = useQueryClient();
  return () =>
    Promise.all(
      [endpointsKey(mode), deliveriesKey(mode)].map((queryKey) =>
        queryClient.invalidateQueries({ queryKey }),
      ),
    );
};

function EndpointFields({
  mode,
  endpoint,
  onSaved,
}: {
  mode: Mode;
  endpoint?: WebhookEndpoint;
  /** Gets the signing secret of a new one. */
  onSaved: (secret?: string) => void;
}) {
  const reload = useReload(mode);
  const form = useForm<EndpointForm>({
    resolver: zodResolver(endpointSchema),
    defaultValues: {
      url: endpoint?.url ?? '',
      events: endpoint?.events ?? ['reservation.confirmed'],
    },
  });
  const { errors, isSubmitting } = form.formState;
  const events = useController({ control: form.control, name: 'events' }).field;

  const submit = form.handleSubmit(async (values) => {
    try {
      if (endpoint) {
        await api.webhooks.update(mode, endpoint.id, values);
        toast.success('Webhook saved');
        onSaved();
      } else {
        const { secret } = await api.webhooks.create(mode, values);
        onSaved(secret);
      }
      await reload();
    } catch (error) {
      form.setError('root', { message: errorMessage(error) });
    }
  });

  return (
    <form onSubmit={submit} noValidate className="grid gap-5">
      <Field label="Address" error={errors.url?.message}>
        <Input
          type="url"
          autoComplete="off"
          placeholder="https://"
          {...form.register('url')}
        />
      </Field>
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-sm font-semibold">
          Tell it when this happens
        </legend>
        {WEBHOOK_EVENTS.map((event) => (
          <Choice
            key={event}
            type="checkbox"
            label={EVENT_LABELS[event]}
            hint={EVENT_HINTS[event]}
            checked={events.value.includes(event)}
            onChange={() =>
              events.onChange(
                events.value.includes(event)
                  ? events.value.filter((item) => item !== event)
                  : [...events.value, event],
              )
            }
          />
        ))}
        <FormError message={errors.events?.message} />
      </fieldset>
      <FormError message={errors.root?.message} />
      <LoadingButton type="submit" loading={isSubmitting}>
        {endpoint ? 'Save webhook' : 'Add webhook'}
      </LoadingButton>
    </form>
  );
}

function EndpointDialog({
  trigger,
  children,
  mode,
  endpoint,
  onSecret,
}: {
  trigger: React.ReactElement;
  children: React.ReactNode;
  mode: Mode;
  endpoint?: WebhookEndpoint;
  onSecret?: (secret: string) => void;
}) {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={trigger}>{children}</DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {endpoint ? 'Edit webhook' : `Add a ${mode} webhook`}
          </DialogTitle>
          <DialogDescription>
            Nimbus sends a POST request to this address each time.
          </DialogDescription>
        </DialogHeader>
        <EndpointFields
          mode={mode}
          endpoint={endpoint}
          onSaved={(secret) => {
            setOpen(false);
            if (secret) onSecret?.(secret);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

function EndpointRow({
  endpoint,
  mode,
  onSecret,
}: {
  endpoint: WebhookEndpoint;
  mode: Mode;
  onSecret: (secret: string) => void;
}) {
  const { id, url, events, enabled } = endpoint;
  const reload = useReload(mode);
  const [asking, setAsking] = useState<'rotate' | 'remove' | null>(null);
  const toggle = useMutation({
    mutationFn: (enabled: boolean) =>
      api.webhooks.update(mode, id, { enabled }),
    onSuccess: reload,
    onError: (error) => toast.error(errorMessage(error)),
  });
  const rotate = useMutation({
    mutationFn: () => api.webhooks.rotate(mode, id),
    onSuccess: ({ secret }) => {
      setAsking(null);
      onSecret(secret);
    },
  });
  const remove = useMutation({
    mutationFn: () => api.webhooks.remove(mode, id),
    onSuccess: async () => {
      await reload();
      toast.success('Webhook deleted');
    },
  });
  const ask = (action: 'rotate' | 'remove') => (isOpen: boolean) => {
    rotate.reset();
    remove.reset();
    setAsking(isOpen ? action : null);
  };

  return (
    <li className="grid gap-4 py-4">
      <div className="flex items-start justify-between gap-6">
        <div className="min-w-0">
          <p className="font-semibold break-all">{url}</p>
          <ul aria-label="Events" className="mt-3 flex flex-wrap gap-1.5">
            {events.map((event) => (
              <li
                key={event}
                className="rounded-full bg-secondary px-2.5 py-1 text-xs font-semibold whitespace-nowrap"
              >
                {EVENT_LABELS[event]}
              </li>
            ))}
          </ul>
        </div>
        <label className="flex items-center gap-2.5 text-sm font-semibold">
          {enabled ? 'On' : 'Off'}
          <Switch
            aria-label={`Send to ${url}`}
            checked={toggle.isPending ? toggle.variables : enabled}
            onCheckedChange={(checked) => toggle.mutate(checked)}
          />
        </label>
      </div>
      <div className="flex flex-wrap gap-2">
        <EndpointDialog
          trigger={
            <Button variant="outline" size="sm" aria-label={`Edit ${url}`} />
          }
          mode={mode}
          endpoint={endpoint}
        >
          Edit
        </EndpointDialog>
        <ConfirmDialog
          trigger={
            <Button variant="outline" size="sm">
              New signing secret
            </Button>
          }
          title="Make a new signing secret?"
          description="The old one stops signing straight away. Your site will turn deliveries away until it checks them with the new one."
          action="Make a new secret"
          error={rotate.error ? errorMessage(rotate.error) : undefined}
          pending={rotate.isPending}
          open={asking === 'rotate'}
          onOpenChange={ask('rotate')}
          onConfirm={() => rotate.mutate()}
        />
        <ConfirmDialog
          trigger={
            <Button variant="ghost" size="sm" aria-label={`Delete ${url}`}>
              Delete
            </Button>
          }
          title="Delete this webhook?"
          description="Its delivery log goes with it. To stop it for a while, switch it off instead."
          action="Delete webhook"
          error={remove.error ? errorMessage(remove.error) : undefined}
          pending={remove.isPending}
          open={asking === 'remove'}
          onOpenChange={ask('remove')}
          onConfirm={() => remove.mutate()}
        />
      </div>
    </li>
  );
}

function DeliveryRow({
  delivery: {
    event,
    status,
    attempts,
    responseCode,
    lastError,
    payload,
    createdAt,
  },
}: {
  delivery: WebhookDelivery;
}) {
  return (
    <li>
      <details className="group">
        <summary className="grid cursor-pointer list-none grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-0.5 rounded-lg py-3 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 sm:grid-cols-[minmax(0,1fr)_10rem_9rem_1rem] [&::-webkit-details-marker]:hidden">
          <span className="font-semibold">{EVENT_LABELS[event]}</span>
          <span className="text-sm text-muted-foreground max-sm:col-start-1">
            {formatMoment(browserTimeZone(), createdAt)}
          </span>
          <span className="max-sm:col-start-2 max-sm:row-start-1">
            <StatusDot tone={TONES[status]} label={DELIVERY_LABELS[status]} />
          </span>
          <ChevronDown
            aria-hidden
            className="size-4 text-muted-foreground transition-transform group-open:rotate-180 max-sm:col-start-2 max-sm:row-start-2 max-sm:justify-self-end"
          />
        </summary>
        <div className="grid gap-3 pb-5">
          <p className="text-sm">
            {responseCode
              ? `Your site answered ${responseCode}`
              : status === 'pending'
                ? 'Not tried yet'
                : 'Your site didn’t answer'}
            {attempts > 1 && `, after ${attempts} tries`}.
            {lastError && !responseCode && ` ${lastError}.`}
          </p>
          <pre
            tabIndex={0}
            aria-label="What was sent"
            className="max-h-80 overflow-auto rounded-lg bg-card p-4 text-[0.8125rem] leading-relaxed outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            {JSON.stringify(payload, null, 2)}
          </pre>
        </div>
      </details>
    </li>
  );
}

function Deliveries({ endpoints }: { endpoints: WebhookEndpoint[] }) {
  const [filters, setFilters] = useState<WebhookFilters>({});
  const list = useWebhookDeliveries(filters);
  const pick =
    (name: keyof WebhookFilters) =>
    ({ target: { value } }: React.ChangeEvent<HTMLSelectElement>) =>
      setFilters((current) => {
        const next = { ...current, [name]: value };
        if (!value) delete next[name];
        return next;
      });

  return (
    <Section title="Deliveries">
      <div className="flex flex-wrap gap-3">
        {endpoints.length > 1 && (
          <NativeSelect
            aria-label="Webhook"
            className="max-w-72"
            onChange={pick('endpointId')}
          >
            <option value="">Every webhook</option>
            {endpoints.map(({ id, url }) => (
              <option key={id} value={id}>
                {url}
              </option>
            ))}
          </NativeSelect>
        )}
        <NativeSelect aria-label="Event" onChange={pick('event')}>
          <option value="">Every event</option>
          {WEBHOOK_EVENTS.map((event) => (
            <option key={event} value={event}>
              {EVENT_LABELS[event]}
            </option>
          ))}
        </NativeSelect>
        <NativeSelect aria-label="Status" onChange={pick('status')}>
          <option value="">Any status</option>
          {DELIVERY_STATUSES.map((status) => (
            <option key={status} value={status}>
              {DELIVERY_LABELS[status]}
            </option>
          ))}
        </NativeSelect>
      </div>
      <Log
        list={list}
        what="The deliveries"
        one="delivery"
        many="deliveries"
        empty={
          Object.keys(filters).length
            ? 'No deliveries match.'
            : 'Nothing sent yet. Deliveries appear here as things happen.'
        }
      >
        {(delivery) => <DeliveryRow key={delivery.id} delivery={delivery} />}
      </Log>
    </Section>
  );
}

export function Webhooks() {
  const mode = useModeStore((state) => state.mode);
  const endpoints = useWebhookEndpoints();
  const [secret, setSecret] = useState<string | null>(null);

  return (
    <SettingsPage
      title="Webhooks"
      intro={
        <>
          Nimbus can tell your site when something happens, such as a ticket
          being scanned.{mode === 'test' && ' These are for test mode.'}{' '}
          <TextLink href="/docs#webhooks">See what it sends</TextLink>
        </>
      }
      action={
        <EndpointDialog trigger={<Button />} mode={mode} onSecret={setSecret}>
          Add a webhook
        </EndpointDialog>
      }
    >
      <Loaded query={endpoints} what="Your webhooks">
        {(data) =>
          data.length ? (
            <>
              <Section title="Where they go">
                <ul className="-mt-5 divide-y">
                  {data.map((endpoint) => (
                    <EndpointRow
                      key={endpoint.id}
                      endpoint={endpoint}
                      mode={mode}
                      onSecret={setSecret}
                    />
                  ))}
                </ul>
              </Section>
              <Deliveries key={mode} endpoints={data} />
            </>
          ) : (
            <p className="max-w-[56ch] text-lg text-muted-foreground">
              No {mode} webhooks yet. Your site works without one, but it won’t
              hear about refunds or check-ins until it asks.
            </p>
          )
        }
      </Loaded>
      <SecretDialog
        secret={secret ? { value: secret, label: 'signing secret' } : null}
        hint="Your site uses it to check that a delivery really came from Nimbus."
        onDone={() => setSecret(null)}
      />
    </SettingsPage>
  );
}
