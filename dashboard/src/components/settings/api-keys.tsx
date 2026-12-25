'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { FormError } from '@/components/shared/field';
import { LoadingButton } from '@/components/shared/loading-button';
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
import { useApiKeys } from '@/hooks/use-settings';
import { apiKeysKey } from '@/hooks/use-setup';
import { api } from '@/lib/api';
import { KEY_KINDS, keyLabel } from '@/lib/api-keys';
import { errorMessage } from '@/lib/errors';
import { formatDay } from '@/lib/schedule';
import { useModeStore } from '@/lib/store';
import type { ApiKey, ApiKeyType, CreatedApiKey, Mode } from '@/lib/types';
import { Choice } from './choice';
import { Loaded, Section, SettingsPage } from './section';
import { SecretDialog } from './secret-dialog';

const useKeyChange = <T,>(
  mode: Mode,
  change: () => Promise<T>,
  onDone: (result: T) => void,
) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: change,
    onSuccess: async (result) => {
      onDone(result);
      await queryClient.invalidateQueries({ queryKey: apiKeysKey(mode) });
    },
  });
};

function CreateKey({
  mode,
  onCreated,
}: {
  mode: Mode;
  onCreated: (key: CreatedApiKey) => void;
}) {
  const [open, setOpen] = useState(false);
  const [type, setType] = useState<ApiKeyType>('publishable');
  const create = useKeyChange(
    mode,
    () => api.apiKeys.create(mode, type),
    (key) => {
      setOpen(false);
      onCreated(key);
    },
  );

  return (
    <Dialog
      open={open}
      onOpenChange={(isOpen) => {
        create.reset();
        setOpen(isOpen);
      }}
    >
      <DialogTrigger render={<Button />}>Create a key</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Create a {mode} key</DialogTitle>
          <DialogDescription>Which kind do you need?</DialogDescription>
        </DialogHeader>
        <div role="radiogroup" aria-label="Kind of key" className="grid gap-2">
          {KEY_KINDS.map(({ type: kind, label, hint }) => (
            <Choice
              key={kind}
              type="radio"
              name="kind"
              label={label}
              hint={hint}
              checked={type === kind}
              onChange={() => {
                create.reset();
                setType(kind);
              }}
            />
          ))}
        </div>
        <FormError
          message={create.error ? errorMessage(create.error) : undefined}
        />
        <LoadingButton
          loading={create.isPending}
          onClick={() => create.mutate()}
        >
          Create key
        </LoadingButton>
      </DialogContent>
    </Dialog>
  );
}

function KeyRow({
  apiKey: { id, type, prefix, last4, createdAt },
  mode,
  onCreated,
}: {
  apiKey: ApiKey;
  mode: Mode;
  onCreated: (key: CreatedApiKey) => void;
}) {
  const [asking, setAsking] = useState<'replace' | 'revoke' | null>(null);
  const label = keyLabel(type);
  const name = `${label.toLowerCase()} ending ${last4}`;
  const replace = useKeyChange(
    mode,
    () => api.apiKeys.roll(mode, id),
    onCreated,
  );
  const revoke = useKeyChange(
    mode,
    () => api.apiKeys.revoke(mode, id),
    () => toast.success(`${label} revoked`),
  );
  const ask = (action: 'replace' | 'revoke') => (isOpen: boolean) => {
    replace.reset();
    revoke.reset();
    setAsking(isOpen ? action : null);
  };

  return (
    <li className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-4">
      <div className="min-w-0 flex-1 basis-64">
        <p className="font-semibold">{label}</p>
        <code className="text-[0.8125rem] text-muted-foreground">
          {prefix}…{last4}
        </code>
        <p className="text-sm text-muted-foreground">
          Created {formatDay(createdAt)}
        </p>
      </div>
      <div className="flex gap-2">
        <ConfirmDialog
          trigger={
            <Button
              variant="outline"
              size="sm"
              aria-label={`Replace the ${name}`}
            >
              Replace
            </Button>
          }
          title={`Replace this ${label.toLowerCase()}?`}
          description="The old key stops working straight away, so your site can’t use Nimbus until you put the new one in."
          action="Replace key"
          error={replace.error ? errorMessage(replace.error) : undefined}
          pending={replace.isPending}
          open={asking === 'replace'}
          onOpenChange={ask('replace')}
          onConfirm={() => replace.mutate()}
        />
        <ConfirmDialog
          trigger={
            <Button variant="ghost" size="sm" aria-label={`Revoke the ${name}`}>
              Revoke
            </Button>
          }
          title={`Revoke this ${label.toLowerCase()}?`}
          description="Anything using it stops working straight away. This can’t be undone."
          action="Revoke key"
          error={revoke.error ? errorMessage(revoke.error) : undefined}
          pending={revoke.isPending}
          open={asking === 'revoke'}
          onOpenChange={ask('revoke')}
          onConfirm={() => revoke.mutate()}
        />
      </div>
    </li>
  );
}

export function ApiKeys() {
  const mode = useModeStore((state) => state.mode);
  const keys = useApiKeys();
  const [created, setCreated] = useState<CreatedApiKey | null>(null);

  return (
    <SettingsPage
      title="API keys"
      intro={
        <>
          Your website uses these to talk to Nimbus.
          {mode === 'test' &&
            ' These are for test mode, and live mode has its own.'}{' '}
          <TextLink href="/docs">Read the API docs</TextLink>
        </>
      }
      action={<CreateKey mode={mode} onCreated={setCreated} />}
    >
      <Loaded query={keys} what="Your keys">
        {(data) => {
          const active = data.filter(({ revokedAt }) => !revokedAt);
          const revoked = data.filter(({ revokedAt }) => revokedAt);
          return (
            <>
              <Section title="In use">
                {active.length ? (
                  <ul className="-mt-5 divide-y">
                    {active.map((key) => (
                      <KeyRow
                        key={key.id}
                        apiKey={key}
                        mode={mode}
                        onCreated={setCreated}
                      />
                    ))}
                  </ul>
                ) : (
                  <p className="text-muted-foreground">
                    No {mode} keys yet. Create one of each kind to connect your
                    site.
                  </p>
                )}
              </Section>
              {revoked.length > 0 && (
                <Section title="Revoked">
                  <ul className="grid gap-2 text-sm text-muted-foreground">
                    {revoked.map(({ id, type, prefix, last4, revokedAt }) => (
                      <li key={id} className="flex flex-wrap gap-x-4">
                        <span className="min-w-32">{keyLabel(type)}</span>
                        <code className="text-[0.8125rem]">
                          {prefix}…{last4}
                        </code>
                        <span>{formatDay(revokedAt!)}</span>
                      </li>
                    ))}
                  </ul>
                </Section>
              )}
            </>
          );
        }}
      </Loaded>
      <SecretDialog
        secret={
          created && {
            value: created.key,
            label: keyLabel(created.type).toLowerCase(),
          }
        }
        onDone={() => setCreated(null)}
      />
    </SettingsPage>
  );
}
