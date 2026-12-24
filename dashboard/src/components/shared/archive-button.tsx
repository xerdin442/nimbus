'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { LoadingButton } from '@/components/shared/loading-button';
import { Button } from '@/components/ui/button';
import { errorMessage } from '@/lib/errors';

/** Archives after asking, or restores straight away, since restoring loses nothing. */
export function ArchiveButton({
  name,
  archived,
  description = '',
  setArchived,
  queryKeys,
}: {
  name: string;
  archived: boolean;
  /** What archiving does, shown before it happens. Not needed for archived items. */
  description?: string;
  setArchived: (archived: boolean) => Promise<unknown>;
  /** What to reload afterwards. */
  queryKeys: readonly unknown[][];
}) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const change = useMutation({
    mutationFn: () => setArchived(!archived),
    onSuccess: async () => {
      await Promise.all(
        queryKeys.map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      );
      setOpen(false);
      toast.success(archived ? `${name} restored` : `${name} archived`);
    },
    onError: (error) => {
      if (archived) toast.error(errorMessage(error));
    },
  });

  if (archived) {
    return (
      <LoadingButton
        variant="outline"
        loading={change.isPending}
        onClick={() => change.mutate()}
        aria-label={`Restore ${name}`}
      >
        Restore
      </LoadingButton>
    );
  }
  return (
    <ConfirmDialog
      trigger={<Button variant="outline">Archive</Button>}
      title={`Archive ${name}?`}
      description={description}
      action="Archive"
      error={change.error ? errorMessage(change.error) : undefined}
      pending={change.isPending}
      open={open}
      onOpenChange={(isOpen) => {
        change.reset();
        setOpen(isOpen);
      }}
      onConfirm={() => change.mutate()}
    />
  );
}
