'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { Field, FormError } from '@/components/shared/field';
import { LoadingButton } from '@/components/shared/loading-button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { screenKey, screensKey } from '@/hooks/use-locations';
import { api } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { screenSchema, type ScreenForm as Values } from '@/lib/schema';
import type { CinemaScreen } from '@/lib/types';

function ScreenForm({
  locationId,
  screen,
  onSaved,
}: {
  locationId: string;
  screen?: CinemaScreen;
  onSaved: (screen: CinemaScreen) => void;
}) {
  const queryClient = useQueryClient();
  const form = useForm<Values>({
    resolver: zodResolver(screenSchema),
    defaultValues: { name: screen?.name ?? '', format: screen?.format ?? '' },
  });
  const { errors, isSubmitting } = form.formState;

  const submit = form.handleSubmit(async ({ name, format }) => {
    try {
      const saved = screen
        ? await api.screens.update(screen.id, { name, format })
        : await api.screens.create(locationId, {
            name,
            format: format || undefined,
          });
      queryClient.setQueryData(screenKey(saved.id), saved);
      await queryClient.invalidateQueries({ queryKey: screensKey(locationId) });
      toast.success(screen ? 'Screen saved' : `${saved.name} added`);
      onSaved(saved);
    } catch (error) {
      form.setError('root', { message: errorMessage(error) });
    }
  });

  return (
    <form onSubmit={submit} noValidate className="grid gap-5">
      <Field label="Name" error={errors.name?.message}>
        <Input placeholder="Screen 1" {...form.register('name')} />
      </Field>
      <Field
        label="Format (optional)"
        hint="Such as IMAX, 3D or 4DX"
        error={errors.format?.message}
      >
        <Input {...form.register('format')} />
      </Field>
      <FormError message={errors.root?.message} />
      <LoadingButton type="submit" loading={isSubmitting}>
        {screen ? 'Save screen' : 'Add screen'}
      </LoadingButton>
    </form>
  );
}

/** Adds a screen to a location, or edits the one it is given. */
export function ScreenDialog({
  trigger,
  locationId,
  screen,
  onSaved,
}: {
  trigger: React.ReactElement;
  locationId: string;
  screen?: CinemaScreen;
  onSaved?: (screen: CinemaScreen) => void;
}) {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={trigger} />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{screen ? 'Edit screen' : 'Add a screen'}</DialogTitle>
          <DialogDescription>
            {screen
              ? 'Customers see the name on their tickets.'
              : 'Name it as it’s signed in the building. Next, you’ll draw its seats.'}
          </DialogDescription>
        </DialogHeader>
        <ScreenForm
          locationId={locationId}
          screen={screen}
          onSaved={(saved) => {
            setOpen(false);
            onSaved?.(saved);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
