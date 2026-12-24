'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { CopyButton } from '@/components/shared/copy-button';
import { FormError } from '@/components/shared/field';
import { LoadingButton } from '@/components/shared/loading-button';
import { Button } from '@/components/ui/button';
import {
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { apiKeysKey } from '@/hooks/use-setup';
import { api } from '@/lib/api';
import type { ApiKeyType, CreatedApiKey, Mode } from '@/lib/types';

const KEYS: { type: ApiKeyType; label: string; hint: string }[] = [
  {
    type: 'publishable',
    label: 'Publishable key',
    hint: 'Safe in your website’s pages. Reads movies, showtimes and seats.',
  },
  {
    type: 'secret',
    label: 'Secret key',
    hint: 'Keep it on your server. Anyone who has it can make reservations.',
  },
];

export function CreateKeysDialog({
  mode,
  onHold,
  onDone,
}: {
  mode: Mode;
  /** Keeps the dialog open while it holds keys that can't be shown again. */
  onHold: (hold: boolean) => void;
  onDone: () => void;
}) {
  const queryClient = useQueryClient();
  const [created, setCreated] = useState<CreatedApiKey[]>([]);

  const create = useMutation({
    mutationFn: async () => {
      let holdsKeys = created.length > 0;
      onHold(true);
      try {
        // One at a time, and only what's missing: a retry must not make a second copy.
        for (const { type } of KEYS) {
          if (created.some((key) => key.type === type)) continue;
          const key = await api.apiKeys.create(mode, type);
          holdsKeys = true;
          setCreated((keys) => [...keys, key]);
        }
      } finally {
        onHold(holdsKeys);
      }
    },
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: apiKeysKey(mode) }),
  });
  const isComplete = created.length === KEYS.length;

  return (
    <DialogContent showCloseButton={!create.isPending && created.length === 0}>
      <DialogHeader>
        <DialogTitle>
          {created.length ? 'Copy your keys now' : `Create ${mode} keys`}
        </DialogTitle>
        <DialogDescription>
          {created.length
            ? 'You won’t see them again. If you lose one, you’ll need to replace it.'
            : 'Your website uses two keys to talk to Nimbus.'}
        </DialogDescription>
      </DialogHeader>
      <ul className="grid gap-5">
        {KEYS.map(({ type, label, hint }) => {
          const key = created.find((item) => item.type === type)?.key;
          return (
            <li key={type} className="grid gap-1.5">
              <p className="font-semibold">{label}</p>
              {key && (
                <div className="flex gap-2">
                  <code className="min-w-0 flex-1 rounded-lg bg-secondary px-3 py-2.5 text-[0.8125rem] break-all select-all">
                    {key}
                  </code>
                  <CopyButton value={key} label={label.toLowerCase()} />
                </div>
              )}
              <p className="text-muted-foreground">{hint}</p>
            </li>
          );
        })}
      </ul>
      <FormError message={create.error?.message} />
      <div className="grid gap-2">
        {!isComplete && (
          <LoadingButton
            loading={create.isPending}
            onClick={() => create.mutate()}
          >
            {created.length ? 'Create the other key' : `Create ${mode} keys`}
          </LoadingButton>
        )}
        {created.length > 0 && !create.isPending && (
          <Button variant={isComplete ? 'default' : 'outline'} onClick={onDone}>
            I’ve saved {isComplete ? 'both keys' : 'this key'}
          </Button>
        )}
      </div>
    </DialogContent>
  );
}
